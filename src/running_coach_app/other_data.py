"""Date-aligned recovery trends and recorded running totals."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

from .dashboard import connect_readonly, private_db
from .garmin_data import activity_db, distance_m, elevation_m, metric_setting, seconds
from .progress_data import range_start


def health_db(root: Path) -> Path:
    return root / "docs" / "garmindb" / "data" / "DBs" / "garmin.db"


def minutes(value: str | None) -> int | None:
    duration = seconds(value)
    return round(duration / 60) if duration is not None else None


def load_other(root: Path, range_name: str = "1m", today: date | None = None) -> dict:
    if range_name not in {"1m", "3m", "6m", "1y"}:
        raise ValueError("Invalid recovery range")
    today = today or date.today()
    first = range_start(today, range_name)
    end = (today + timedelta(days=1)).isoformat()
    daily = {}
    cursor = first
    while cursor <= today:
        daily[cursor.isoformat()] = {
            "date": cursor.isoformat(),
            "sleep_duration_min": None,
            "sleep_score": None,
            "deep_min": None,
            "light_min": None,
            "rem_min": None,
            "awake_min": None,
            "hrv_ms": None,
            "resting_hr_bpm": None,
            "training_readiness": None,
            "body_battery_am": None,
            "stress_avg": None,
        }
        cursor += timedelta(days=1)
    with connect_readonly(health_db(root)) as connection:
        for row in connection.execute(
            """SELECT day,total_sleep,deep_sleep,light_sleep,rem_sleep,awake,score
               FROM sleep WHERE day >= ? AND day < ?""",
            (first.isoformat(), end),
        ):
            entry = daily.get(row["day"][:10])
            if entry:
                entry.update(
                    {
                        "sleep_duration_min": minutes(row["total_sleep"]),
                        "sleep_score": row["score"],
                        "deep_min": minutes(row["deep_sleep"]),
                        "light_min": minutes(row["light_sleep"]),
                        "rem_min": minutes(row["rem_sleep"]),
                        "awake_min": minutes(row["awake"]),
                    }
                )
        for row in connection.execute(
            "SELECT day,last_night_avg FROM hrv WHERE day >= ? AND day < ?",
            (first.isoformat(), end),
        ):
            entry = daily.get(row["day"][:10])
            if entry:
                entry["hrv_ms"] = row["last_night_avg"]
        for row in connection.execute(
            "SELECT day,resting_heart_rate FROM resting_hr WHERE day >= ? AND day < ?",
            (first.isoformat(), end),
        ):
            entry = daily.get(row["day"][:10])
            if entry:
                entry["resting_hr_bpm"] = row["resting_heart_rate"]
    try:
        with connect_readonly(private_db(root)) as connection:
            for row in connection.execute(
                """SELECT recovery_date,sleep_duration_min,sleep_score,resting_hr_bpm,
                          hrv_overnight_ms,training_readiness,body_battery_am,stress_avg
                   FROM recovery_daily WHERE recovery_date >= ? AND recovery_date < ?""",
                (first.isoformat(), end),
            ):
                entry = daily.get(row["recovery_date"])
                if not entry:
                    continue
                for field in (
                    "sleep_duration_min",
                    "sleep_score",
                    "resting_hr_bpm",
                    "training_readiness",
                    "body_battery_am",
                    "stress_avg",
                ):
                    if row[field] is not None:
                        entry[field] = row[field]
                if row["hrv_overnight_ms"] is not None:
                    entry["hrv_ms"] = row["hrv_overnight_ms"]
    except FileNotFoundError:
        pass

    metric = metric_setting(root)
    with connect_readonly(activity_db(root)) as connection:
        coverage = connection.execute(
            "SELECT min(start_time),max(start_time) FROM activities WHERE lower(sport)='running'"
        ).fetchone()
        totals = {
            "run_count": 0,
            "distance_m": 0.0,
            "duration_s": 0,
            "ascent_m": 0.0,
            "longest_m": 0.0,
        }
        if coverage[0]:
            excluded = connection.execute(
                """SELECT count(*) FROM activities a WHERE lower(sport)='running'
                   AND start_time >= ? AND start_time < ?
                   AND NOT EXISTS(SELECT 1 FROM activity_records r WHERE r.activity_id=a.activity_id)""",
                (coverage[0][:10], end),
            ).fetchone()[0]
            for row in connection.execute(
                """SELECT distance,elapsed_time,ascent FROM activities
                   WHERE lower(sport)='running' AND start_time >= ? AND start_time < ?
                     AND EXISTS(SELECT 1 FROM activity_records r WHERE r.activity_id=activities.activity_id)""",
                (coverage[0][:10], end),
            ):
                distance = distance_m(row["distance"], metric) or 0
                totals["run_count"] += 1
                totals["distance_m"] += distance
                totals["duration_s"] += seconds(row["elapsed_time"]) or 0
                totals["ascent_m"] += elevation_m(row["ascent"], metric) or 0
                totals["longest_m"] = max(totals["longest_m"], distance)
        totals["distance_m"] = round(totals["distance_m"], 2)
        totals["ascent_m"] = round(totals["ascent_m"], 2)
        totals["summary_only_excluded"] = excluded if coverage[0] else 0
    return {
        "as_of": today.isoformat(),
        "range": range_name,
        "days": list(daily.values()),
        "totals": totals,
        "coverage_start": coverage[0][:10] if coverage[0] else None,
        "latest_run_at": coverage[1],
        "source_note": "GarminDB history, with validated recovery entries taking precedence on overlapping dates. Missing values remain gaps.",
    }
