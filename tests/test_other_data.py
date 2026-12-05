from __future__ import annotations

from datetime import date
from pathlib import Path
import sqlite3
import tempfile
import unittest

from running_coach_app.other_data import load_other


class OtherDataTest(unittest.TestCase):
    def test_recovery_precedence_and_missing_days(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db_dir = root / "docs" / "garmindb" / "data" / "DBs"
            db_dir.mkdir(parents=True)
            (root / "docs" / "garmindb" / "GarminConnectConfig.json").write_text(
                '{"settings":{"metric":true}}', encoding="utf-8"
            )
            health = sqlite3.connect(db_dir / "garmin.db")
            health.executescript("""
                CREATE TABLE sleep(day TEXT,total_sleep TEXT,deep_sleep TEXT,light_sleep TEXT,rem_sleep TEXT,awake TEXT,score INTEGER);
                CREATE TABLE hrv(day TEXT,last_night_avg INTEGER);
                CREATE TABLE resting_hr(day TEXT,resting_heart_rate REAL);
                INSERT INTO sleep VALUES ('2026-11-04','07:00:00','01:00:00','04:00:00','02:00:00','00:30:00',70);
                INSERT INTO hrv VALUES ('2026-11-04',50);
                INSERT INTO resting_hr VALUES ('2026-11-04',48);
            """)
            health.close()
            activity = sqlite3.connect(db_dir / "garmin_activities.db")
            activity.executescript("""
                CREATE TABLE activities(activity_id TEXT,sport TEXT,start_time TEXT,distance REAL,elapsed_time TEXT,ascent REAL);
                CREATE TABLE activity_records(activity_id TEXT);
                INSERT INTO activities VALUES ('1','running','2026-11-04 08:00:00',5,'00:30:00',10);
                INSERT INTO activities VALUES ('2','running','2026-11-03 08:00:00',49,'06:50:00',200);
                INSERT INTO activity_records VALUES ('1');
            """)
            activity.close()
            coach = sqlite3.connect(root / "docs" / "running_data.db")
            coach.execute(
                "CREATE TABLE recovery_daily(recovery_date TEXT,sleep_duration_min INTEGER,sleep_score INTEGER,resting_hr_bpm INTEGER,hrv_overnight_ms REAL,training_readiness INTEGER,body_battery_am INTEGER,stress_avg INTEGER)"
            )
            coach.execute(
                "INSERT INTO recovery_daily VALUES ('2026-11-04',440,82,47,53,75,80,20)"
            )
            coach.commit()
            coach.close()
            result = load_other(root, "1m", date(2026, 11, 5))
        self.assertEqual(result["totals"]["distance_m"], 5000)
        self.assertEqual(result["totals"]["run_count"], 1)
        self.assertEqual(result["totals"]["longest_m"], 5000)
        self.assertEqual(result["totals"]["summary_only_excluded"], 1)
        day = next(entry for entry in result["days"] if entry["date"] == "2026-11-04")
        self.assertEqual(day["sleep_duration_min"], 440)
        self.assertEqual(day["deep_min"], 60)
        self.assertEqual(day["hrv_ms"], 53)
        self.assertIsNone(result["days"][-1]["sleep_score"])


if __name__ == "__main__":
    unittest.main()
