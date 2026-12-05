from __future__ import annotations

from datetime import date, datetime, timedelta
import sqlite3
import unittest

from running_coach_app.progress_data import fastest_window, weekly_streak


class ProgressCalculationsTest(unittest.TestCase):
    def test_fastest_elapsed_window_interpolates_distance(self) -> None:
        base = datetime(2026, 11, 4, 8)
        stream = [
            {"distance_m": 0, "at": base},
            {"distance_m": 1000, "at": base + timedelta(minutes=5)},
            {"distance_m": 2000, "at": base + timedelta(minutes=10)},
            {"distance_m": 3000, "at": base + timedelta(minutes=15)},
        ]
        self.assertEqual(fastest_window(stream, 1609.344), 483)
        self.assertIsNone(fastest_window(stream, 5000))

    def test_streak_uses_any_activity_and_open_week_grace(self) -> None:
        connection = sqlite3.connect(":memory:")
        connection.execute("CREATE TABLE activities(start_time TEXT, sport TEXT)")
        connection.executemany(
            "INSERT INTO activities VALUES (?,?)",
            [
                ("2026-10-21 08:00:00", "walking"),
                ("2026-10-29 08:00:00", "running"),
            ],
        )
        self.assertEqual(weekly_streak(connection, date(2026, 11, 5)), 2)
        connection.execute(
            "INSERT INTO activities VALUES ('2026-11-04 08:00:00','boxing')"
        )
        self.assertEqual(weekly_streak(connection, date(2026, 11, 5)), 3)
        self.assertEqual(weekly_streak(connection, date(2026, 11, 9)), 3)
        connection.close()


if __name__ == "__main__":
    unittest.main()
