"""Read-only GarminDB activity access. GPS never leaves this module as coordinates."""

from __future__ import annotations

import base64
import binascii
from datetime import date, datetime
import json
import math
from pathlib import Path
import sqlite3

from .dashboard import connect_readonly, private_db

MILE_M = 1609.344


def activity_db(root: Path) -> Path:
    return root / "docs" / "garmindb" / "data" / "DBs" / "garmin_activities.db"


def metric_setting(root: Path) -> bool:
    path = root / "docs" / "garmindb" / "GarminConnectConfig.json"
    try:
        value = json.loads(path.read_text(encoding="utf-8"))["settings"]["metric"]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise FileNotFoundError("GarminDB unit setting") from error
    if not isinstance(value, bool):
        raise FileNotFoundError("GarminDB unit setting")
    return value


def distance_m(value: float | None, metric: bool) -> float | None:
    return (
        None if value is None else round(float(value) * (1000 if metric else MILE_M), 2)
    )


def elevation_m(value: float | None, metric: bool) -> float | None:
    return None if value is None else round(float(value) * (1 if metric else 0.3048), 2)


def seconds(value: str | None) -> int | None:
    if not value:
        return None
    try:
        parts = [float(part) for part in str(value).split(":")]
        if len(parts) == 3:
            return round(parts[0] * 3600 + parts[1] * 60 + parts[2])
        if len(parts) == 2:
            return round(parts[0] * 60 + parts[1])
    except ValueError:
        pass
    return None


def public_id(activity_id: str) -> str:
    return f"garmin:{activity_id}"


def raw_id(activity_id: str) -> str:
    if not activity_id.startswith("garmin:") or not activity_id[7:].isdigit():
        raise ValueError("Invalid activity ID")
    return activity_id[7:]


def encode_cursor(start: str, activity_id: str) -> str:
    return (
        base64.urlsafe_b64encode(json.dumps([start, activity_id]).encode())
        .decode()
        .rstrip("=")
    )


def decode_cursor(value: str) -> tuple[str, str]:
    try:
        pair = json.loads(base64.urlsafe_b64decode(value + "=" * (-len(value) % 4)))
        if (
            not isinstance(pair, list)
            or len(pair) != 2
            or not all(isinstance(x, str) for x in pair)
        ):
            raise ValueError
        datetime.fromisoformat(pair[0])
        if not pair[1].isdigit():
            raise ValueError
        return pair[0], pair[1]
    except (
        ValueError,
        UnicodeDecodeError,
        json.JSONDecodeError,
        binascii.Error,
    ) as error:
        raise ValueError("Invalid cursor") from error


def summary(row: sqlite3.Row, metric: bool) -> dict:
    result = {
        "id": public_id(str(row["activity_id"])),
        "name": row["name"] or (row["sport"] or "Activity").title(),
        "sport": (row["sport"] or "other").lower(),
        "sub_sport": row["sub_sport"],
        "started_at": row["start_time"],
        "distance_m": distance_m(row["distance"], metric),
        "elapsed_s": seconds(row["elapsed_time"]),
        "moving_s": seconds(row["moving_time"]),
        "avg_hr_bpm": row["avg_hr"],
        "ascent_m": elevation_m(row["ascent"], metric),
    }
    if "gps_points" in row.keys():
        result["has_route"] = row["gps_points"] >= 2
    if "record_count" in row.keys():
        result["has_records"] = row["record_count"] > 0
    return result


def list_activities(
    root: Path,
    sport: str | None = None,
    cursor: str | None = None,
    limit: int = 20,
    start_date: str | None = None,
    end_date: str | None = None,
    verified_only: bool = False,
) -> dict:
    metric = metric_setting(root)
    limit = max(1, min(limit, 50))
    clauses = []
    params: list = []
    if sport and sport != "all":
        clauses.append("lower(sport) = ?")
        params.append(sport.lower())
    if verified_only:
        clauses.append(
            "EXISTS(SELECT 1 FROM activity_records r WHERE r.activity_id=activities.activity_id)"
        )
    for value in (start_date, end_date):
        if value:
            try:
                date.fromisoformat(value)
            except ValueError as error:
                raise ValueError("Invalid date filter") from error
    if start_date:
        clauses.append("substr(start_time,1,10) >= ?")
        params.append(start_date)
    if end_date:
        clauses.append("substr(start_time,1,10) <= ?")
        params.append(end_date)
    if start_date and end_date and start_date > end_date:
        raise ValueError("Invalid date range")
    if cursor:
        start, activity_id = decode_cursor(cursor)
        clauses.append("(start_time < ? OR (start_time = ? AND activity_id < ?))")
        params.extend((start, start, activity_id))
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with connect_readonly(activity_db(root)) as connection:
        sports = [
            row[0].lower()
            for row in connection.execute(
                "SELECT DISTINCT sport FROM activities WHERE sport IS NOT NULL ORDER BY sport"
            )
        ]
        rows = connection.execute(
            f"""SELECT activity_id,name,sport,sub_sport,start_time,distance,elapsed_time,
                       moving_time,avg_hr,ascent,
                       (SELECT count(*) FROM activity_records r WHERE r.activity_id=activities.activity_id
                        AND r.position_lat IS NOT NULL AND r.position_long IS NOT NULL) AS gps_points,
                       (SELECT count(*) FROM activity_records r WHERE r.activity_id=activities.activity_id) AS record_count
                FROM activities {where}
                ORDER BY start_time DESC, activity_id DESC LIMIT ?""",
            (*params, limit + 1),
        ).fetchall()
        latest = connection.execute(
            "SELECT max(start_time) FROM activities"
        ).fetchone()[0]
    has_more = len(rows) > limit
    rows = rows[:limit]
    next_cursor = (
        encode_cursor(rows[-1]["start_time"], str(rows[-1]["activity_id"]))
        if has_more
        else None
    )
    return {
        "items": [summary(row, metric) for row in rows],
        "next_cursor": next_cursor,
        "sports": sports,
        "latest_activity_at": latest,
    }


def activity_row(
    connection: sqlite3.Connection, activity_id: str
) -> sqlite3.Row | None:
    return connection.execute(
        """SELECT activity_id,name,description,sport,sub_sport,start_time,distance,
                  elapsed_time,moving_time,avg_hr,max_hr,avg_cadence,ascent,descent,
                  calories,training_effect,anaerobic_training_effect
           FROM activities WHERE activity_id = ?""",
        (raw_id(activity_id),),
    ).fetchone()


def record_stream(
    connection: sqlite3.Connection,
    activity_id: str,
    metric: bool,
    include_gps: bool = True,
) -> list[dict]:
    gps_columns = (
        "position_lat,position_long"
        if include_gps
        else "NULL AS position_lat,NULL AS position_long"
    )
    rows = connection.execute(
        f"SELECT timestamp,distance,{gps_columns} FROM activity_records WHERE activity_id = ? ORDER BY record",
        (raw_id(activity_id),),
    )
    stream = []
    for row in rows:
        try:
            at = datetime.fromisoformat(row["timestamp"])
        except (TypeError, ValueError):
            continue
        stream.append(
            {
                "at": at,
                "distance_m": distance_m(row["distance"], metric),
                "lat": row["position_lat"],
                "lon": row["position_long"],
            }
        )
    return stream


def splits_from_stream(stream: list[dict]) -> list[dict]:
    valid = [point for point in stream if point["distance_m"] is not None]
    if len(valid) < 2:
        return []
    result = []
    target = MILE_M
    start_time = valid[0]["at"]
    last_crossing = start_time
    previous = valid[0]
    for point in valid[1:]:
        before = previous["distance_m"]
        after = point["distance_m"]
        if (
            after is None
            or before is None
            or after < before
            or point["at"] <= previous["at"]
        ):
            previous = point
            continue
        while after >= target and before < target:
            fraction = (target - before) / (after - before)
            crossing = previous["at"] + (point["at"] - previous["at"]) * fraction
            result.append(
                {
                    "mile": len(result) + 1,
                    "elapsed_s": round((crossing - last_crossing).total_seconds()),
                }
            )
            last_crossing = crossing
            target += MILE_M
        previous = point
    return result


def load_activity(root: Path, activity_id: str) -> dict | None:
    metric = metric_setting(root)
    with connect_readonly(activity_db(root)) as connection:
        row = activity_row(connection, activity_id)
        if row is None:
            return None
        result = summary(row, metric)
        stream = record_stream(connection, activity_id, metric)
        result.update(
            {
                "description": row["description"],
                "max_hr_bpm": row["max_hr"],
                "avg_cadence": row["avg_cadence"],
                "descent_m": elevation_m(row["descent"], metric),
                "calories": row["calories"],
                "training_effect": row["training_effect"],
                "anaerobic_training_effect": row["anaerobic_training_effect"],
                "splits": splits_from_stream(stream),
                "has_records": len(stream) > 0,
                "has_route": sum(
                    point["lat"] is not None and point["lon"] is not None
                    for point in stream
                )
                >= 2,
            }
        )
    try:
        with connect_readonly(private_db(root)) as connection:
            review = connection.execute(
                "SELECT outcome,rpe,reviewed_at FROM activity_reviews WHERE source_activity_id = ?",
                (activity_id,),
            ).fetchone()
            result["review"] = dict(review) if review else None
    except FileNotFoundError:
        result["review"] = None
    return result


def route_svg(root: Path, activity_id: str) -> str | None:
    metric = metric_setting(root)
    with connect_readonly(activity_db(root)) as connection:
        if activity_row(connection, activity_id) is None:
            return None
        points = [
            (float(point["lat"]), float(point["lon"]))
            for point in record_stream(connection, activity_id, metric)
            if point["lat"] is not None and point["lon"] is not None
        ]
    if len(points) < 2:
        return None
    stride = max(1, math.ceil(len(points) / 350))
    points = points[::stride]
    center_lat = sum(point[0] for point in points) / len(points)
    flat = [(lon * math.cos(math.radians(center_lat)), -lat) for lat, lon in points]
    xs, ys = [point[0] for point in flat], [point[1] for point in flat]
    span = max(max(xs) - min(xs), max(ys) - min(ys), 1e-9)
    path = " ".join(
        f"{'M' if index == 0 else 'L'}{(x-min(xs))/span*280+20:.1f},{(y-min(ys))/span*180+20:.1f}"
        for index, (x, y) in enumerate(flat)
    )
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" role="img" aria-label="Location-free route trace"><rect width="320" height="220" rx="16" fill="#eaf2eb"/><path d="{path}" fill="none" stroke="#286b4e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
