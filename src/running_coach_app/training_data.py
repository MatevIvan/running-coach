"""Date-bounded reads and manager-backed writes for the private training log."""

from __future__ import annotations

from contextlib import contextmanager
from datetime import date, timedelta
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys

from .dashboard import connect_readonly, private_db, session_preparation


class TrainingUnavailable(Exception):
    pass


class TrainingConflict(Exception):
    pass


@contextmanager
def training_db(root: Path):
    try:
        with connect_readonly(private_db(root)) as connection:
            installed = connection.execute(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'gym_workouts'"
            ).fetchone()
            if not installed:
                raise TrainingUnavailable
            connection.execute("BEGIN")
            yield connection
    except (FileNotFoundError, sqlite3.Error) as exc:
        raise TrainingUnavailable from exc


def load_calendar(root: Path, month: str | None, today: date | None = None) -> dict:
    today = today or date.today()
    month = today.isoformat()[:7] if month is None else month
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}", month):
        raise ValueError("Use YYYY-MM for the calendar month")
    first = date.fromisoformat(f"{month}-01")
    if first.year == 9999:
        raise ValueError("Calendar month is out of range")
    following = (first.replace(day=28) + timedelta(days=4)).replace(day=1)
    bounds = (first.isoformat(), following.isoformat())
    with training_db(root) as connection:
        sessions = connection.execute(
            """SELECT s.session_id AS id, s.planned_date AS date, s.session_type AS type, s.title,
                      s.status, g.workout_id AS log_id, g.performed_on
               FROM plan_sessions s JOIN plan_weeks w USING (week_id)
               JOIN training_blocks b USING (block_id)
               LEFT JOIN gym_workouts g ON g.plan_session_id = s.session_id
               WHERE b.status = 'active' AND s.status NOT IN ('superseded', 'cancelled')
                 AND s.planned_date >= ? AND s.planned_date < ?
               ORDER BY s.planned_date, s.session_id""",
            bounds,
        ).fetchall()
        logs = connection.execute(
            """SELECT g.workout_id AS id, g.performed_on AS date, g.plan_session_id,
                      COALESCE(s.title, 'Unscheduled workout') AS title,
                      COALESCE(s.session_type, CASE WHEN EXISTS (
                          SELECT 1 FROM gym_workout_items i JOIN exercises e USING (exercise_key)
                          WHERE i.workout_id = g.workout_id AND e.exercise_type NOT IN ('stretch', 'mobility')
                      ) THEN 'strength' ELSE 'mobility' END) AS type
               FROM gym_workouts g LEFT JOIN plan_sessions s ON s.session_id = g.plan_session_id
               WHERE g.performed_on >= ? AND g.performed_on < ?
               ORDER BY g.performed_on, g.created_at, g.workout_id""",
            bounds,
        ).fetchall()
        return {
            "month": month, "today": today.isoformat(),
            "sessions": [dict(row) for row in sessions],
            "logs": [dict(row) for row in logs],
        }


def exercise_catalog(connection: sqlite3.Connection) -> dict[str, dict]:
    library = {
        row["key"]: {**dict(row), "muscles": []}
        for row in connection.execute(
            """SELECT exercise_key AS key, name, description, form_cues,
                      exercise_type AS type, equipment, measurement
               FROM exercises ORDER BY name COLLATE NOCASE"""
        )
    }
    for row in connection.execute(
        """SELECT x.exercise_key, m.muscle_key AS key, m.name
           FROM exercise_muscles x JOIN muscle_groups m USING (muscle_key) ORDER BY m.name"""
    ):
        library[row["exercise_key"]]["muscles"].append({"key": row["key"], "name": row["name"]})
    return library


def load_library(root: Path) -> dict:
    with training_db(root) as connection:
        return {"exercises": list(exercise_catalog(connection).values())}


def workout_detail(connection: sqlite3.Connection, workout_id: str, library: dict) -> dict | None:
    workout = connection.execute(
        """SELECT g.workout_id AS id, g.plan_session_id, g.performed_on,
                  COALESCE(s.title, 'Unscheduled workout') AS title
           FROM gym_workouts g LEFT JOIN plan_sessions s ON s.session_id = g.plan_session_id
           WHERE g.workout_id = ?""",
        (workout_id,),
    ).fetchone()
    if not workout:
        return None
    items = {}
    for row in connection.execute(
        """SELECT i.workout_item_id, i.plan_item_id, i.exercise_key, s.set_no,
                  s.reps, s.weight, s.weight_unit, s.duration_s
           FROM gym_workout_items i JOIN gym_workout_sets s USING (workout_item_id)
           WHERE i.workout_id = ? ORDER BY i.sequence_no, s.set_no""", (workout_id,)
    ):
        if row["workout_item_id"] not in items:
            items[row["workout_item_id"]] = {
                "id": row["workout_item_id"], "plan_item_id": row["plan_item_id"],
                "exercise": library[row["exercise_key"]], "sets": [],
            }
        items[row["workout_item_id"]]["sets"].append({
            field: row[field] for field in ("set_no", "reps", "weight", "weight_unit", "duration_s")
        })
    return {**dict(workout), "items": list(items.values())}


def load_workout(root: Path, workout_id: str) -> dict | None:
    with training_db(root) as connection:
        return workout_detail(connection, workout_id, exercise_catalog(connection))


def load_session(root: Path, session_id: int) -> dict | None:
    with training_db(root) as connection:
        session = connection.execute(
            """SELECT s.session_id AS id, s.planned_date AS date, s.session_type AS type,
                      s.title, s.status, s.target_distance_m, s.target_duration_s,
                      s.intensity, s.notes, g.workout_id
               FROM plan_sessions s LEFT JOIN gym_workouts g ON g.plan_session_id = s.session_id
               WHERE s.session_id = ?""", (session_id,),
        ).fetchone()
        if not session:
            return None
        preparation = session_preparation(connection, session_id)
        has_preparation = any(preparation.values())
        library = exercise_catalog(connection) if has_preparation or session["workout_id"] or session["type"] in ("strength", "mobility") else {}
        items = {}
        for row in connection.execute(
            """SELECT i.item_id AS id, i.instructions, i.target_distance_m, i.target_duration_s,
                      i.intensity, x.exercise_key
               FROM plan_items i LEFT JOIN plan_item_exercises x ON x.plan_item_id = i.item_id
               WHERE i.session_id = ? ORDER BY i.sequence_no, x.option_order""", (session_id,)
        ):
            if row["id"] not in items:
                items[row["id"]] = {
                    **{field: row[field] for field in row.keys() if field != "exercise_key"}, "options": [],
                }
            if row["exercise_key"] in library:
                items[row["id"]]["options"].append(library[row["exercise_key"]])
        result = dict(session)
        log_id = result.pop("workout_id")
        return {
            **result, "items": list(items.values()),
            "preparation": {
                phase: [{**step, "exercise": library.get(step["exercise_key"])} for step in steps]
                for phase, steps in preparation.items()
            },
            "log": workout_detail(connection, log_id, library) if log_id else None,
        }


def load_training_progress(
    root: Path, exercise_key: str | None, weeks: int, today: date | None = None
) -> dict:
    today = today or date.today()
    monday = today - timedelta(days=today.weekday())
    start = monday - timedelta(weeks=weeks - 1)
    bounds = (start.isoformat(), today.isoformat())
    with training_db(root) as connection:
        logged = connection.execute(
            """SELECT DISTINCT e.exercise_key AS key, e.name, e.measurement
               FROM gym_workouts g JOIN gym_workout_items i USING (workout_id)
               JOIN exercises e USING (exercise_key) WHERE g.performed_on BETWEEN ? AND ?
               ORDER BY e.name COLLATE NOCASE""", bounds,
        ).fetchall()
        if exercise_key is None and logged:
            exercise_key = logged[0]["key"]
        selected = next((dict(row) for row in logged if row["key"] == exercise_key), None)
        weekly = {
            start + timedelta(weeks=index): {"strength": 0, "mobility": 0}
            for index in range(weeks)
        }
        for row in connection.execute(
            """SELECT g.performed_on,
                      MAX(e.exercise_type IN ('stretch', 'mobility')) AS mobility,
                      MAX(e.exercise_type NOT IN ('stretch', 'mobility')) AS strength
               FROM gym_workouts g JOIN gym_workout_items i USING (workout_id)
               JOIN exercises e USING (exercise_key) WHERE g.performed_on BETWEEN ? AND ?
               GROUP BY g.workout_id""", bounds,
        ):
            day = date.fromisoformat(row["performed_on"])
            count = weekly[day - timedelta(days=day.weekday())]
            count["strength"] += row["strength"]
            count["mobility"] += row["mobility"]
        points = {}
        if selected:
            for row in connection.execute(
                """SELECT g.performed_on AS date, s.reps, s.weight, s.weight_unit, s.duration_s
                   FROM gym_workouts g JOIN gym_workout_items i USING (workout_id)
                   JOIN gym_workout_sets s USING (workout_item_id)
                   WHERE g.performed_on BETWEEN ? AND ? AND i.exercise_key = ?
                   ORDER BY g.performed_on, g.created_at, i.sequence_no, s.set_no""", (*bounds, exercise_key),
            ):
                day = row["date"]
                if selected["measurement"] == "duration":
                    point = points.setdefault(day, {"date": day, "value": 0})
                    point["value"] += row["duration_s"]
                else:
                    weight = row["weight"]
                    value = (weight * 0.45359237 if row["weight_unit"] == "lb" else weight) if weight is not None else row["reps"]
                    if day not in points or (value, row["reps"]) > (points[day]["value"], points[day]["reps"]):
                        points[day] = {"date": day, "value": value, "reps": row["reps"],
                                       "weight": weight, "weight_unit": row["weight_unit"]}
        return {
            "weeks": [{"starts_on": day.isoformat(), **values} for day, values in weekly.items()],
            "exercises": [dict(row) for row in logged], "selected": selected, "points": list(points.values()),
        }


def save_workout(root: Path, workout_id: str, payload: dict, single_exercise: bool = False) -> dict:
    with training_db(root):
        pass
    manager = Path(__file__).resolve().parents[2] / ".agents" / "scripts" / "manage_running_data.py"
    command = [sys.executable, str(manager), "--project-root", str(root), "save-gym-workout"]
    if single_exercise:
        command.append("--single-exercise")
    try:
        result = subprocess.run(
            command,
            input=json.dumps({**payload, "id": workout_id}), capture_output=True, text=True,
            encoding="utf-8", timeout=15, check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise TrainingUnavailable from exc
    if result.returncode == 3:
        raise TrainingConflict
    if result.returncode == 2 and result.stderr.startswith("INVALID WORKOUT: "):
        raise ValueError(result.stderr.strip().removeprefix("INVALID WORKOUT: "))
    if result.returncode:
        raise TrainingUnavailable
    saved = load_workout(root, workout_id)
    if not saved:
        raise TrainingUnavailable
    return saved
