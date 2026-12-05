from __future__ import annotations

import asyncio
import json
import sqlite3
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from running_coach_app.api import HEALTH_RESPONSE, create_app
from running_coach_app.server import DEFAULT_PORT, HOST
from running_coach_app.dashboard import load_plan
from datetime import date


async def asgi_get(
    app, path: str, *, method: str = "GET", headers: dict[str, str] | None = None, body: bytes = b"",
) -> tuple[int, dict[str, str], bytes]:
    url = urlsplit(path)
    messages: list[dict] = []
    request_sent = False

    async def receive() -> dict:
        nonlocal request_sent
        if not request_sent:
            request_sent = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message: dict) -> None:
        messages.append(message)

    await app(
        {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": method,
            "scheme": "http",
            "path": url.path,
            "raw_path": url.path.encode("ascii"),
            "query_string": url.query.encode("ascii"),
            "headers": [(name.lower().encode("ascii"), value.encode("ascii")) for name, value in (headers or {}).items()],
            "client": ("127.0.0.1", 50000),
            "server": (HOST, DEFAULT_PORT),
            "root_path": "",
        },
        receive,
        send,
    )

    start = next(
        message for message in messages if message["type"] == "http.response.start"
    )
    headers = {
        key.decode("latin-1"): value.decode("latin-1")
        for key, value in start.get("headers", [])
    }
    body = b"".join(
        message.get("body", b"")
        for message in messages
        if message["type"] == "http.response.body"
    )
    return start["status"], headers, body


class LocalBackendTest(unittest.TestCase):
    @patch("running_coach_app.progress_data.date", wraps=date)
    def test_activity_list_detail_and_private_route(self, clock) -> None:
        clock.today.return_value = date(2026, 11, 5)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db_dir = root / "docs" / "garmindb" / "data" / "DBs"
            db_dir.mkdir(parents=True)
            (root / "docs" / "garmindb" / "GarminConnectConfig.json").write_text(
                '{"settings":{"metric":true}}', encoding="utf-8"
            )
            connection = sqlite3.connect(db_dir / "garmin_activities.db")
            connection.executescript("""
                CREATE TABLE activities(activity_id TEXT PRIMARY KEY,name TEXT,description TEXT,sport TEXT,sub_sport TEXT,start_time TEXT,distance REAL,elapsed_time TEXT,moving_time TEXT,avg_hr INTEGER,max_hr INTEGER,avg_cadence INTEGER,ascent REAL,descent REAL,calories INTEGER,training_effect REAL,anaerobic_training_effect REAL);
                CREATE TABLE activity_records(activity_id TEXT,record INTEGER,timestamp TEXT,distance REAL,position_lat REAL,position_long REAL);
                INSERT INTO activities(activity_id,name,sport,start_time,distance,elapsed_time,moving_time,avg_hr,ascent) VALUES ('101','Morning run','running','2026-11-04 08:00:00',3.4,'00:20:00','00:19:30',145,20),('102','Walk','walking','2026-11-03 12:00:00',2,'00:30:00','00:29:00',90,0);
                INSERT INTO activity_records VALUES ('101',1,'2026-11-04 08:00:00',0,47.123456,-122.987654),('101',2,'2026-11-04 08:10:00',1.7,47.124456,-122.986654),('101',3,'2026-11-04 08:20:00',3.4,47.125456,-122.985654);
            """)
            connection.close()
            app = create_app(project_root=root)
            status, _, body = asyncio.run(
                asgi_get(app, "/api/activities?sport=running&limit=1")
            )
            listed = json.loads(body)
            self.assertEqual(status, 200)
            self.assertEqual(len(listed["items"]), 1)
            self.assertEqual(listed["items"][0]["distance_m"], 3400)
            status, _, body = asyncio.run(asgi_get(app, "/api/activities?limit=1"))
            first_page = json.loads(body)
            self.assertIsNotNone(first_page["next_cursor"])
            status, _, body = asyncio.run(
                asgi_get(
                    app, f"/api/activities?limit=1&cursor={first_page['next_cursor']}"
                )
            )
            self.assertEqual(json.loads(body)["items"][0]["id"], "garmin:102")
            status, _, _ = asyncio.run(asgi_get(app, "/api/activities?cursor=invalid!"))
            self.assertEqual(status, 400)
            status, _, body = asyncio.run(asgi_get(app, "/api/activities/garmin:101"))
            detail = json.loads(body)
            self.assertEqual(status, 200)
            self.assertEqual(detail["splits"][0]["mile"], 1)
            self.assertNotIn("position_lat", detail)
            status, headers, body = asyncio.run(
                asgi_get(app, "/api/activities/garmin:101/route.svg")
            )
            self.assertEqual(status, 200)
            self.assertTrue(headers["content-type"].startswith("image/svg+xml"))
            self.assertNotIn(b"47.123456", body)
            self.assertNotIn(b"-122.987654", body)
            self.assertIn(b"Location-free route trace", body)
            status, _, body = asyncio.run(
                asgi_get(app, "/api/progress?range=1w&sport=running&metric=distance")
            )
            progress = json.loads(body)
            self.assertEqual(status, 200)
            self.assertEqual(progress["streak_weeks"], 1)
            self.assertEqual(sum(item["count"] for item in progress["buckets"]), 1)
            status, _, body = asyncio.run(
                asgi_get(app, "/api/progress?range=1w&sport=all&metric=count")
            )
            all_sports = json.loads(body)
            self.assertEqual(all_sports["summary_only_excluded"], 1)
            self.assertEqual(sum(item["count"] for item in all_sports["buckets"]), 1)
            status, _, body = asyncio.run(asgi_get(app, "/api/progress/efforts"))
            efforts = json.loads(body)
            self.assertEqual(status, 200)
            self.assertEqual(efforts["efforts"][0]["best"]["activity_id"], "garmin:101")

    def test_plan_reads_active_block_and_two_weeks(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            docs = root / "docs"
            docs.mkdir()
            import sqlite3

            connection = sqlite3.connect(docs / "running_data.db")
            schema = (
                Path(__file__).resolve().parents[1]
                / ".agents"
                / "running_data"
                / "migrations"
                / "001_initial.sql"
            ).read_text(encoding="utf-8")
            connection.executescript(schema)
            connection.execute(
                "INSERT INTO training_blocks(block_id,name,objective,starts_on,ends_on,status,reassess_on) VALUES (1,'Base','Build consistency','2026-11-02','2026-11-15','active','2026-11-15')"
            )
            connection.execute(
                "INSERT INTO plan_weeks(week_id,block_id,starts_on,ends_on,objective,target_distance_m,status) VALUES (1,1,'2026-11-02','2026-11-08','Easy miles',16093.44,'active'),(2,1,'2026-11-09','2026-11-15','Longer run',19312.128,'planned')"
            )
            connection.execute(
                "INSERT INTO plan_sessions(session_id,week_id,planned_date,session_type,title,status,notes) VALUES (1,1,'2026-11-05','easy_run','Easy run','planned','Keep it conversational')"
            )
            connection.commit()
            connection.close()
            plan = load_plan(root, date(2026, 11, 5))
        self.assertEqual(plan["block"]["name"], "Base")
        self.assertEqual(len(plan["current_week"]["days"]), 7)
        self.assertEqual(
            plan["current_week"]["days"][3]["sessions"][0]["notes"],
            "Keep it conversational",
        )
        self.assertEqual(plan["next_week"]["objective"], "Longer run")

    def test_health_response_is_exact_and_private_state_free(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            private_marker = Path(directory) / "private-athlete-value"
            private_marker.write_text("must-not-be-returned", encoding="utf-8")
            app = create_app(Path(directory) / "missing-frontend")

            status, headers, body = asyncio.run(asgi_get(app, "/api/health"))

        self.assertEqual(status, 200)
        self.assertEqual(headers["content-type"], "application/json")
        self.assertEqual(json.loads(body), HEALTH_RESPONSE)
        self.assertNotIn(b"must-not-be-returned", body)

    def test_server_defaults_are_loopback_only(self) -> None:
        self.assertEqual(HOST, "127.0.0.1")
        self.assertEqual(DEFAULT_PORT, 8000)

    def test_compiled_frontend_is_served_at_root(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            frontend = Path(directory)
            (frontend / "index.html").write_text(
                "<!doctype html><h1>Running Coach is ready</h1>",
                encoding="utf-8",
            )
            app = create_app(frontend)

            status, headers, body = asyncio.run(asgi_get(app, "/"))
            page_responses = {
                path: asyncio.run(asgi_get(app, path))
                for path in (
                    "/plan",
                    "/progress",
                    "/activities",
                    "/activities/garmin:101",
                    "/other",
                )
            }
            invalid_activity = asyncio.run(asgi_get(app, "/activities/not-an-id"))
            unknown_page = asyncio.run(asgi_get(app, "/unknown"))

        self.assertEqual(status, 200)
        self.assertTrue(headers["content-type"].startswith("text/html"))
        self.assertIn(b"Running Coach is ready", body)
        for page_status, page_headers, page_body in page_responses.values():
            self.assertEqual(page_status, 200)
            self.assertTrue(page_headers["content-type"].startswith("text/html"))
            self.assertIn(b"Running Coach is ready", page_body)
        self.assertEqual(invalid_activity[0], 404)
        self.assertEqual(unknown_page[0], 404)


if __name__ == "__main__":
    unittest.main()
