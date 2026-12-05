"""Activity aggregation, weekly streaks, and elapsed-time running efforts."""

from __future__ import annotations

from bisect import bisect_left
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path
import sqlite3

from .dashboard import connect_readonly
from .garmin_data import (
    MILE_M,
    activity_db,
    distance_m,
    elevation_m,
    metric_setting,
    public_id,
    record_stream,
    seconds,
)

RANGES = {"1w", "1m", "3m", "6m", "ytd", "1y"}
METRICS = {"distance", "time", "elevation", "count"}
EFFORT_DISTANCES = {
    "1 mi": MILE_M,
    "5K": 5000.0,
    "10K": 10000.0,
    "Half marathon": 21097.5,
    "Marathon": 42195.0,
}


def range_start(today: date, range_name: str) -> date:
    if range_name == "1w":
        return today - timedelta(days=6)
    if range_name == "1m":
        return today - timedelta(days=29)
    if range_name == "3m":
        return today - timedelta(weeks=11, days=today.weekday())
    if range_name == "6m":
        return today - timedelta(weeks=23, days=today.weekday())
    if range_name == "ytd":
        return date(today.year, 1, 1)
    if range_name == "1y":
        return today - timedelta(weeks=51, days=today.weekday())
    raise ValueError("Invalid range")


def week_start(day: date) -> date:
    return day - timedelta(days=day.weekday())


def weekly_streak(connection: sqlite3.Connection, today: date) -> int:
    # The current week remains open until next Monday; an empty current week does not break a prior streak.
    earliest = connection.execute("SELECT min(start_time) FROM activities").fetchone()[
        0
    ]
    if not earliest:
        return 0
    activity_weeks = {
        week_start(date.fromisoformat(row[0][:10]))
        for row in connection.execute(
            "SELECT start_time FROM activities WHERE start_time >= ? AND start_time < ?",
            (earliest[:10], (today + timedelta(days=1)).isoformat()),
        )
        if row[0]
    }
    cursor = week_start(today)
    if cursor not in activity_weeks:
        cursor -= timedelta(weeks=1)
    streak = 0
    while cursor in activity_weeks:
        streak += 1
        cursor -= timedelta(weeks=1)
    return streak


def load_progress(
    root: Path,
    range_name: str = "3m",
    sport: str = "running",
    metric_name: str = "distance",
    today: date | None = None,
) -> dict:
    if range_name not in RANGES or metric_name not in METRICS:
        raise ValueError("Invalid progress filter")
    today = today or date.today()
    first = range_start(today, range_name)
    metric = metric_setting(root)
    with connect_readonly(activity_db(root)) as connection:
        sports = [
            row[0].lower()
            for row in connection.execute(
                "SELECT DISTINCT sport FROM activities WHERE sport IS NOT NULL ORDER BY sport"
            )
        ]
        rows = connection.execute(
            """SELECT start_time,sport,distance,elapsed_time,ascent FROM activities a
               WHERE start_time >= ? AND start_time < ?
                 AND EXISTS(SELECT 1 FROM activity_records r WHERE r.activity_id=a.activity_id)
               ORDER BY start_time""",
            (first.isoformat(), (today + timedelta(days=1)).isoformat()),
        )
        by_day: dict[date, dict] = {}
        for row in rows:
            if sport != "all" and (row["sport"] or "").lower() != sport:
                continue
            day = date.fromisoformat(row["start_time"][:10])
            bucket = by_day.setdefault(
                day, {"distance": 0.0, "time": 0.0, "elevation": 0.0, "count": 0}
            )
            bucket["distance"] += distance_m(row["distance"], metric) or 0
            bucket["time"] += seconds(row["elapsed_time"]) or 0
            bucket["elevation"] += elevation_m(row["ascent"], metric) or 0
            bucket["count"] += 1
        streak = weekly_streak(connection, today)
        coverage = connection.execute(
            "SELECT min(start_time),max(start_time) FROM activities"
        ).fetchone()
        excluded = connection.execute(
            """SELECT count(*) FROM activities a WHERE start_time >= ? AND start_time < ?
               AND (? = 'all' OR lower(sport) = ?)
               AND NOT EXISTS(SELECT 1 FROM activity_records r WHERE r.activity_id=a.activity_id)""",
            (first.isoformat(), (today + timedelta(days=1)).isoformat(), sport, sport),
        ).fetchone()[0]
    buckets = []
    pointer = first if range_name == "1w" else week_start(first)
    step = timedelta(days=1 if range_name == "1w" else 7)
    while pointer <= today:
        end = min(pointer + step - timedelta(days=1), today)
        values = [value for day, value in by_day.items() if pointer <= day <= end]
        buckets.append(
            {
                "start": pointer.isoformat(),
                "end": end.isoformat(),
                "value": round(sum(item[metric_name] for item in values), 2),
                "count": sum(item["count"] for item in values),
            }
        )
        pointer += step
    return {
        "as_of": today.isoformat(),
        "range": range_name,
        "sport": sport,
        "metric": metric_name,
        "buckets": buckets,
        "streak_weeks": streak,
        "sports": sports,
        "coverage_start": coverage[0][:10] if coverage[0] else None,
        "latest_activity_at": coverage[1],
        "summary_only_excluded": excluded,
    }


def valid_effort_points(stream: list[dict]) -> tuple[list[float], list[float]]:
    points = [
        (point["distance_m"], point["at"])
        for point in stream
        if point["distance_m"] is not None
    ]
    if len(points) < 2:
        return [], []
    distances = [float(points[0][0])]
    times = [0.0]
    origin = points[0][1]
    for distance, at in points[1:]:
        elapsed = (at - origin).total_seconds()
        if elapsed <= times[-1] or distance < distances[-1]:
            return [], []
        if distance == distances[-1]:
            times[-1] = (
                elapsed  # A pause at the same distance is outside a later effort window.
            )
            continue
        if (distance - distances[-1]) / (elapsed - times[-1]) > 12:
            return [], []
        distances.append(float(distance))
        times.append(elapsed)
    return distances, times


def time_at_distance(
    distances: list[float], times: list[float], target: float
) -> float:
    index = bisect_left(distances, target)
    if index == 0:
        return times[0]
    if index >= len(distances):
        return times[-1]
    if distances[index] == target:
        return times[index]
    fraction = (target - distances[index - 1]) / (
        distances[index] - distances[index - 1]
    )
    return times[index - 1] + fraction * (times[index] - times[index - 1])


def fastest_window(stream: list[dict], target_m: float) -> int | None:
    distances, times = valid_effort_points(stream)
    if not distances or distances[-1] - distances[0] < target_m:
        return None
    candidates = [
        distance for distance in distances if distance + target_m <= distances[-1]
    ]
    candidates.extend(
        distance - target_m
        for distance in distances
        if distance - target_m >= distances[0]
    )
    return round(
        min(
            time_at_distance(distances, times, start + target_m)
            - time_at_distance(distances, times, start)
            for start in candidates
        )
    )


@lru_cache(maxsize=8)
def _efforts_cached(
    db_path: str, changed_ns: int, metric: bool, today_iso: str
) -> list[dict]:
    today = date.fromisoformat(today_iso)
    best: dict[str, dict] = {}
    recent: dict[str, dict] = {}
    with connect_readonly(Path(db_path)) as connection:
        earliest = connection.execute(
            "SELECT min(start_time) FROM activities WHERE lower(sport)='running'"
        ).fetchone()[0]
        if not earliest:
            return [
                {"distance": label, "best": None, "recent": None}
                for label in EFFORT_DISTANCES
            ]
        rows = connection.execute(
            """SELECT activity_id,name,start_time FROM activities WHERE lower(sport)='running'
               AND start_time >= ? AND start_time < ? ORDER BY start_time DESC""",
            (earliest[:10], (today + timedelta(days=1)).isoformat()),
        )
        for row in rows:
            activity_id = public_id(str(row["activity_id"]))
            stream = record_stream(connection, activity_id, metric, include_gps=False)
            for label, target_m in EFFORT_DISTANCES.items():
                elapsed = fastest_window(stream, target_m)
                if elapsed is None:
                    continue
                item = {
                    "distance": label,
                    "distance_m": target_m,
                    "elapsed_s": elapsed,
                    "activity_id": activity_id,
                    "activity_name": row["name"] or "Run",
                    "started_at": row["start_time"],
                }
                if label not in best or elapsed < best[label]["elapsed_s"]:
                    best[label] = item
                if date.fromisoformat(row["start_time"][:10]) >= today - timedelta(
                    days=180
                ) and (label not in recent or elapsed < recent[label]["elapsed_s"]):
                    recent[label] = item
    return [
        {"distance": label, "best": best.get(label), "recent": recent.get(label)}
        for label in EFFORT_DISTANCES
    ]


def load_efforts(root: Path, today: date | None = None) -> dict:
    today = today or date.today()
    path = activity_db(root)
    if not path.is_file():
        raise FileNotFoundError(path.name)
    metric = metric_setting(root)
    efforts = _efforts_cached(
        str(path), path.stat().st_mtime_ns, metric, today.isoformat()
    )
    predictions = []
    for label, target_m in EFFORT_DISTANCES.items():
        sources = [
            entry["recent"]
            for entry in efforts
            if entry["recent"]
            and target_m / 2.2 <= entry["recent"]["distance_m"] < target_m
        ]
        candidates = [
            {
                "seconds": round(
                    source["elapsed_s"] * (target_m / source["distance_m"]) ** 1.10
                ),
                "source": source,
            }
            for source in sources
        ]
        chosen = (
            min(candidates, key=lambda item: item["seconds"]) if candidates else None
        )
        predictions.append(
            {
                "distance": label,
                "estimated_s": chosen["seconds"] if chosen else None,
                "source": chosen["source"] if chosen else None,
                "confidence": "low" if chosen else None,
            }
        )
    return {
        "as_of": today.isoformat(),
        "efforts": [
            {"distance": entry["distance"], "best": entry["best"]} for entry in efforts
        ],
        "predictions": predictions,
        "method": "Elapsed-time effort extrapolation, exponent 1.10; training efforts may not reflect race performance or readiness.",
    }
