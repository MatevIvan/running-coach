"""Read-only, view-specific data for the local dashboard."""

from __future__ import annotations

from datetime import date, timedelta
from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Iterator


def private_db(root: Path) -> Path:
    return root / "docs" / "running_data.db"


@contextmanager
def connect_readonly(path: Path) -> Iterator[sqlite3.Connection]:
    if not path.is_file():
        raise FileNotFoundError(path.name)
    connection = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA query_only = ON")
    connection.execute("PRAGMA busy_timeout = 5000")
    try:
        yield connection
    finally:
        connection.close()


def session_preparation(connection: sqlite3.Connection, session_id: int) -> dict:
    phases: dict[str, list[dict]] = {"warmup": [], "cooldown": []}
    if connection.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'plan_session_preparation'"
    ).fetchone():
        for step in connection.execute(
            """SELECT phase, exercise_key, instructions FROM plan_session_preparation
               WHERE session_id = ? ORDER BY phase, sequence_no""", (session_id,),
        ):
            phases[step["phase"]].append({"exercise_key": step["exercise_key"], "instructions": step["instructions"]})
    return phases


def week_payload(
    connection: sqlite3.Connection, block_id: int, monday: date
) -> dict | None:
    row = connection.execute(
        """SELECT week_id, starts_on, ends_on, objective, target_distance_m, status
           FROM plan_weeks WHERE block_id = ? AND starts_on = ?""",
        (block_id, monday.isoformat()),
    ).fetchone()
    if row is None:
        return None
    days = []
    for offset in range(7):
        day = monday + timedelta(days=offset)
        sessions = []
        for session in connection.execute(
            """SELECT session_id, session_type, title, status, target_distance_m,
                      target_duration_s, intensity, notes
               FROM plan_sessions WHERE week_id = ? AND planned_date = ?
               ORDER BY session_id""",
            (row["week_id"], day.isoformat()),
        ):
            items = [
                dict(item)
                for item in connection.execute(
                    """SELECT item_type, target_distance_m, target_duration_s, intensity, instructions
                   FROM plan_items WHERE session_id = ? ORDER BY sequence_no""",
                    (session["session_id"],),
                )
            ]
            sessions.append(
                {
                    "id": session["session_id"],
                    "type": session["session_type"],
                    "title": session["title"],
                    "status": session["status"],
                    "target_distance_m": session["target_distance_m"],
                    "target_duration_s": session["target_duration_s"],
                    "intensity": session["intensity"],
                    "notes": session["notes"],
                    "items": items,
                    "preparation": session_preparation(connection, session["session_id"]),
                }
            )
        days.append({"date": day.isoformat(), "sessions": sessions})
    return {
        "starts_on": row["starts_on"],
        "ends_on": row["ends_on"],
        "objective": row["objective"],
        "target_distance_m": row["target_distance_m"],
        "status": row["status"],
        "days": days,
    }


def load_plan(root: Path, today: date | None = None) -> dict:
    today = today or date.today()
    monday = today - timedelta(days=today.weekday())
    with connect_readonly(private_db(root)) as connection:
        block = connection.execute(
            """SELECT block_id, name, objective, starts_on, ends_on, reassess_on
               FROM training_blocks WHERE status = 'active'
               ORDER BY starts_on DESC, block_id DESC LIMIT 1"""
        ).fetchone()
        if block is None:
            return {
                "as_of": today.isoformat(),
                "block": None,
                "current_week": None,
                "next_week": None,
            }
        current = week_payload(connection, block["block_id"], monday)
        following = week_payload(
            connection, block["block_id"], monday + timedelta(days=7)
        )
        event = connection.execute(
            """SELECT e.name, e.event_date, e.distance_m, e.status
               FROM events e JOIN training_blocks b ON b.event_id = e.event_id
               WHERE b.block_id = ? AND e.status = 'confirmed'""",
            (block["block_id"],),
        ).fetchone()
        return {
            "as_of": today.isoformat(),
            "block": {
                "name": block["name"],
                "objective": block["objective"],
                "starts_on": block["starts_on"],
                "ends_on": block["ends_on"],
                "reassess_on": block["reassess_on"],
                "event": dict(event) if event else None,
            },
            "current_week": current,
            "next_week": following,
        }
