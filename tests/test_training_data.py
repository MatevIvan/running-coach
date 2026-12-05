from __future__ import annotations

import asyncio
from datetime import date, timedelta
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4

from running_coach_app.api import create_app
from running_coach_app.dashboard import load_plan

from test_local_backend import asgi_get
from test_manage_running_data import MODULE


class TrainingDataTest(unittest.TestCase):
    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        (self.root / "AGENTS.md").write_text("test", encoding="utf-8")
        today = date.today()
        self.start = today - timedelta(days=today.weekday(), weeks=1)
        self.performed = (self.start + timedelta(days=3)).isoformat()
        self.connection = MODULE.connect(self.root)
        self.addCleanup(self.connection.close)
        old_migrations = self.root / "old_migrations"
        old_migrations.mkdir()
        shutil.copy2(MODULE.MIGRATIONS_DIR / "001_initial.sql", old_migrations)
        with patch.object(MODULE, "MIGRATIONS_DIR", old_migrations):
            self.assertEqual(MODULE.apply_migrations(self.connection), [1])
        MODULE.upsert_plan_payload(self.connection, {
            "block": {
                "name": "Synthetic block", "starts_on": self.start.isoformat(),
                "ends_on": (self.start + timedelta(days=6)).isoformat(),
                "objective": "Exercise test",
            },
            "weeks": [{
                "starts_on": self.start.isoformat(), "ends_on": (self.start + timedelta(days=6)).isoformat(),
                "sessions": [{
                    "planned_date": self.start.isoformat(), "session_type": "strength", "title": "Lift A",
                    "items": [
                        {"item_type": "exercise", "instructions": "Squat: Chair sit-to-stand or goblet box squat, 8–12 reps. 1 set."},
                        {"item_type": "exercise", "instructions": "Unrecognized: Keep the original note."},
                    ],
                }, {
                    "planned_date": self.start.isoformat(), "session_type": "easy_run", "title": "Run",
                    "target_distance_m": 5000,
                }, {
                    "planned_date": self.start.isoformat(), "session_type": "mobility", "title": "Mobility",
                    "notes": "Try ankle rocks, hip flexor stretch, calf stretch, and cat-cow or open-book.",
                }],
            }],
        })
        self.connection.commit()
        self.frontend = self.root / "frontend"
        self.frontend.mkdir()
        (self.frontend / "index.html").write_text("<main>Training</main>", encoding="utf-8")
        self.app = create_app(frontend_directory=self.frontend, project_root=self.root)

    def request(self, path, *, data=None, method="PUT", origin="http://127.0.0.1:8000", host="127.0.0.1:8000", content_type="application/json"):
        options = {"method": "GET"} if data is None else {
            "method": method, "headers": {"Host": host, "Origin": origin, "Content-Type": content_type},
            "body": json.dumps(data).encode(),
        }
        status, headers, body = asyncio.run(asgi_get(self.app, path, **options))
        return status, headers, json.loads(body) if "application/json" in headers.get("content-type", "") else body

    def migrate(self):
        self.assertEqual(MODULE.apply_migrations(self.connection), [2, 3])
        self.assertEqual(MODULE.apply_migrations(self.connection), [])

    def link_plan(self):
        result = subprocess.run(
            [sys.executable, MODULE.__file__, "--project-root", str(self.root), "link-gym-plan"],
            check=True, capture_output=True, text=True, encoding="utf-8",
        )
        return json.loads(result.stdout)

    def test_upgrade_and_repeatable_plan_links(self):
        status, _, _ = self.request("/api/training/calendar")
        self.assertEqual(status, 503)
        self.assertEqual(self.request("/api/health")[0], 200)
        original = self.connection.execute("SELECT * FROM plan_sessions ORDER BY session_id").fetchall()
        self.migrate()
        self.assertEqual(self.link_plan(), {
            "linked_strength_items": 1, "added_mobility_items": 4, "unmatched_strength_items": 1,
        })
        self.assertEqual(self.link_plan()["added_mobility_items"], 0)
        self.assertEqual(self.connection.execute("SELECT * FROM plan_sessions ORDER BY session_id").fetchall(), original)
        _, headers, detail = self.request("/api/training/sessions/1")
        self.assertEqual(headers["cache-control"], "private, no-store")
        self.assertEqual([option["key"] for option in detail["items"][0]["options"]], [
            "chair-sit-to-stand", "goblet-box-squat",
        ])
        self.assertIn("Keep the original note", detail["items"][1]["instructions"])
        self.assertEqual(detail["items"][1]["options"], [])
        _, _, mobility = self.request("/api/training/sessions/3")
        self.assertEqual(len(mobility["items"]), 4)
        self.assertEqual(mobility["items"][1]["options"][0]["measurement"], "duration")
        _, _, calendar = self.request(f"/api/training/calendar?month={self.start.isoformat()[:7]}")
        self.assertEqual([entry["title"] for entry in calendar["sessions"]], ["Lift A", "Run", "Mobility"])
        self.assertEqual(calendar["logs"], [])
        self.assertEqual(self.request("/api/training/calendar?month=2026-13")[0], 422)
        self.assertEqual(self.request("/training")[0], 200)

    def test_structured_coach_plan_exercise_keys(self):
        self.migrate()
        MODULE.upsert_plan_payload(self.connection, {
            "block": {
                "name": "Synthetic block", "starts_on": self.start.isoformat(),
                "ends_on": (self.start + timedelta(days=6)).isoformat(), "objective": "Exercise test",
            },
            "weeks": [{
                "starts_on": self.start.isoformat(), "ends_on": (self.start + timedelta(days=6)).isoformat(),
                "sessions": [{
                    "planned_date": self.start.isoformat(), "session_type": "strength", "title": "Lift A",
                    "items": [{"instructions": "Practice this movement", "exercise_keys": ["bird-dog", "dead-bug"]}],
                }],
            }],
        })
        self.connection.commit()
        _, _, detail = self.request("/api/training/sessions/1")
        self.assertEqual([option["key"] for option in detail["items"][0]["options"]], ["bird-dog", "dead-bug"])
        self.link_plan()
        _, _, detail = self.request("/api/training/sessions/1")
        self.assertEqual([option["key"] for option in detail["items"][0]["options"]], ["bird-dog", "dead-bug"])

    def test_preparation_backfill_keeps_the_existing_schedule_and_workout_items(self):
        self.migrate()
        self.link_plan()
        sessions_before = self.connection.execute("SELECT * FROM plan_sessions ORDER BY session_id").fetchall()
        items_before = self.connection.execute("SELECT * FROM plan_items ORDER BY item_id").fetchall()
        first = MODULE.link_plan_preparation(self.connection, self.start)
        self.assertEqual(first["sessions_updated"], 3)
        self.assertEqual(MODULE.link_plan_preparation(self.connection, self.start), {"sessions_updated": 0, "steps_added": 0})
        self.connection.commit()
        self.assertEqual(self.connection.execute("SELECT * FROM plan_sessions ORDER BY session_id").fetchall(), sessions_before)
        self.assertEqual(self.connection.execute("SELECT * FROM plan_items ORDER BY item_id").fetchall(), items_before)
        self.assertEqual(self.connection.execute("SELECT count(*) FROM gym_workouts").fetchone()[0], 0)
        _, _, run = self.request("/api/training/sessions/2")
        self.assertEqual(run["target_distance_m"], 5000)
        self.assertEqual(run["preparation"]["warmup"][1]["exercise"]["key"], "ankle-rock")
        self.assertEqual(run["preparation"]["cooldown"][1]["exercise"]["key"], "calf-stretch")
        plan = load_plan(self.root, today=self.start)
        summary = plan["current_week"]["days"][0]["sessions"][1]
        self.assertEqual(summary["preparation"]["warmup"][1]["exercise_key"], "ankle-rock")

    def test_future_plan_defaults_and_custom_phases(self):
        self.migrate()
        start = (date.today() + timedelta(days=7)).isoformat()
        end = (date.fromisoformat(start) + timedelta(days=6)).isoformat()
        plan = {
            "block": {"name": "Next block", "starts_on": start, "ends_on": end, "objective": "Practice"},
            "weeks": [{"starts_on": start, "ends_on": end, "sessions": [
                {"planned_date": start, "title": "Ride", "session_type": "cycling",
                 "warmup": [{"instructions": "Pedal easily first."}]},
                {"planned_date": start, "title": "Rest", "session_type": "rest"},
                {"planned_date": start, "title": "Review", "session_type": "review"},
                {"planned_date": start, "title": "Completed", "session_type": "mobility", "status": "completed"},
            ]}],
        }
        MODULE.upsert_plan_payload(self.connection, plan)
        del plan["weeks"][0]["sessions"][0]["warmup"]
        MODULE.upsert_plan_payload(self.connection, plan)
        MODULE.link_plan_preparation(self.connection, date.fromisoformat(start))
        self.connection.commit()
        _, _, ride = self.request("/api/training/sessions/4")
        self.assertEqual(ride["preparation"]["warmup"], [
            {"instructions": "Pedal easily first.", "exercise_key": None, "exercise": None},
        ])
        self.assertTrue(ride["preparation"]["cooldown"])
        for session_id in (5, 6, 7):
            _, _, detail = self.request(f"/api/training/sessions/{session_id}")
            self.assertEqual(detail["preparation"], {"warmup": [], "cooldown": []})

    def test_logging_editing_and_progress_use_actual_sets(self):
        self.migrate()
        self.link_plan()
        _, _, detail = self.request("/api/training/sessions/1")
        self.assertIsNone(detail["log"])
        slot = detail["items"][0]["id"]
        path = f"/api/training/logs/{uuid4()}"
        payload = {"plan_session_id": 1, "performed_on": self.performed, "items": [{
            "plan_item_id": slot, "exercise_key": "goblet-box-squat", "sets": [
                {"reps": 12, "weight": 25, "weight_unit": "lb"},
                {"reps": 8, "weight": 12, "weight_unit": "kg"},
            ],
        }]}
        self.assertEqual(self.request(path, data=payload, origin="https://example.org")[0], 403)
        self.assertEqual(self.request(path, data=payload, host="example.org", origin="http://example.org")[0], 403)
        self.assertEqual(self.request(path, data=payload, content_type="text/plain")[0], 415)
        self.assertEqual(self.request(path)[0], 404)
        status, _, saved = self.request(path, data=payload)
        self.assertEqual(status, 200, saved)
        self.assertEqual(saved["performed_on"], self.performed)
        self.assertEqual(saved["items"][0]["exercise"]["name"], "Goblet box squat")
        self.assertEqual([row["weight_unit"] for row in saved["items"][0]["sets"]], ["lb", "kg"])
        self.assertEqual(self.request(f"/api/training/logs/{uuid4()}", data=payload)[0], 409)
        self.assertEqual(self.request(path, data=payload)[0], 200)
        _, _, planned = self.request(f"/api/training/calendar?month={self.start.isoformat()[:7]}")
        self.assertEqual(planned["sessions"][0]["performed_on"], self.performed)
        _, _, actual = self.request(f"/api/training/calendar?month={self.performed[:7]}")
        self.assertEqual(actual["logs"][0]["date"], self.performed)

        _, _, progress = self.request("/api/training/progress?exercise=goblet-box-squat")
        self.assertEqual(progress["points"][0]["value"], 12)
        self.assertEqual(progress["points"][0]["reps"], 8)
        self.assertEqual(progress["weeks"][-2]["strength"], 1)
        payload["items"][0]["sets"].append({"reps": 0, "weight": 40, "weight_unit": "lb"})
        self.assertEqual(self.request(path, data=payload)[0], 422)
        self.assertEqual(len(self.request(path)[2]["items"][0]["sets"]), 2)
        payload["items"][0]["sets"] = [{"reps": 9, "weight": 13, "weight_unit": "kg"}]
        self.assertEqual(len(self.request(path, data=payload)[2]["items"][0]["sets"]), 1)
        self.link_plan()
        self.assertEqual(self.request(path)[2]["items"][0]["sets"][0]["weight"], 13)

        unscheduled = {
            "performed_on": self.performed, "items": [
                {"exercise_key": "calf-stretch", "sets": [{"duration_s": 20}, {"duration_s": 30}]},
                {"exercise_key": "chair-sit-to-stand", "sets": [{"reps": 8}, {"reps": 10}]},
            ],
        }
        self.assertEqual(self.request(f"/api/training/logs/{uuid4()}", data=unscheduled)[0], 200)
        _, _, progress = self.request("/api/training/progress?exercise=calf-stretch")
        self.assertEqual(progress["points"], [{"date": self.performed, "value": 50}])
        self.assertEqual(progress["weeks"][-2]["mobility"], 1)
        self.assertEqual(progress["weeks"][-2]["strength"], 2)
        _, _, reps = self.request("/api/training/progress?exercise=chair-sit-to-stand")
        self.assertEqual(reps["points"][0]["value"], 10)
        self.assertEqual(self.connection.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(self.connection.execute("SELECT status FROM plan_sessions WHERE session_id = 1").fetchone()[0], "planned")

        wrong_slot = {"plan_session_id": 1, "performed_on": self.performed, "items": [
            {"plan_item_id": slot, "exercise_key": "calf-stretch", "sets": [{"duration_s": 25}]},
        ]}
        self.assertEqual(self.request(path, data=wrong_slot)[0], 422)

    def test_single_exercise_saves_preserve_other_items_and_the_workout_date(self):
        self.migrate()
        self.link_plan()
        MODULE.set_exercise_options(self.connection, 2, ["calf-stretch"])
        self.connection.commit()
        path = f"/api/training/logs/{uuid4()}"
        squat = {"plan_item_id": 1, "exercise_key": "chair-sit-to-stand", "sets": [{"reps": 8}]}
        stretch = {"plan_item_id": 2, "exercise_key": "calf-stretch", "sets": [{"duration_s": 30}]}
        payload = {"plan_session_id": 1, "performed_on": self.performed}
        status, _, first = self.request(path, method="PATCH", data={**payload, "items": [squat]})
        self.assertEqual(status, 200, first)
        self.assertEqual(len(first["items"]), 1)
        status, _, both = self.request(path, method="PATCH", data={**payload, "items": [stretch]})
        self.assertEqual(status, 200, both)
        self.assertEqual(both["items"][0], first["items"][0])
        edit = {**squat, "workout_item_id": first["items"][0]["id"], "sets": [{"reps": 10}]}
        self.assertEqual(self.request(path, method="PATCH", data={**payload, "items": [edit]}, origin="https://example.org")[0], 403)
        self.assertEqual(self.request(path, method="PATCH", data={
            **payload, "performed_on": self.start.isoformat(), "items": [edit],
        })[0], 409)
        self.assertEqual(self.request(path, method="PATCH", data={**payload, "items": [edit, stretch]})[0], 422)
        status, _, edited = self.request(path, method="PATCH", data={**payload, "items": [edit]})
        self.assertEqual(status, 200, edited)
        self.assertEqual(edited["items"][0]["sets"][0]["reps"], 10)
        self.assertEqual(edited["items"][1], both["items"][1])
        self.assertEqual(edited["performed_on"], self.performed)

        ad_hoc_path = f"/api/training/logs/{uuid4()}"
        unplanned = {**payload, "plan_session_id": None}
        calf = {**stretch, "plan_item_id": None}
        _, _, unscheduled = self.request(ad_hoc_path, data={**unplanned, "items": [calf, calf]})
        status, _, edited_unscheduled = self.request(ad_hoc_path, method="PATCH", data={
            **unplanned, "items": [{**calf, "workout_item_id": unscheduled["items"][1]["id"],
                                     "sets": [{"duration_s": 45}]}],
        })
        self.assertEqual(status, 200, edited_unscheduled)
        self.assertEqual([item["sets"][0]["duration_s"] for item in edited_unscheduled["items"]], [30, 45])


if __name__ == "__main__":
    unittest.main()
