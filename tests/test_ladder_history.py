import unittest

from scripts import ladder_history as lh


def snapshot(timestamp, heroes=True):
    return {"time": timestamp, "heroes": [{"hero": "test"}] if heroes else []}


class LadderHistoryTests(unittest.TestCase):
    def setUp(self):
        self.league = "am2-sc-trade"
        self.empty = {"schema": 1, "league": self.league, "snapshots": []}

    def test_selects_latest_real_capture_per_day_and_preserves_old_days(self):
        old = lh.history(
            self.league,
            self.empty,
            [
                ("a" * 40, snapshot("2026-12-04T01:00:00Z")),
                ("b" * 40, snapshot("2026-12-04T02:00:00Z")),
            ],
        )
        result = lh.history(
            self.league,
            old,
            [
                ("c" * 40, snapshot("2026-12-05T02:00:00Z")),
                ("d" * 40, snapshot("2026-12-04T01:00:00Z")),
                ("e" * 40, snapshot("2026-12-06T01:00:00Z", heroes=False)),
            ],
        )
        self.assertEqual(
            [x["revision"] for x in result["snapshots"]], ["c" * 40, "b" * 40]
        )
        self.assertEqual(lh.history(self.league, result, []), result)

    def test_rejects_mismatched_league_or_unqualified_time(self):
        with self.assertRaises(ValueError):
            lh.history("am2-hc-trade", self.empty, [])
        with self.assertRaises(ValueError):
            lh.history(
                self.league,
                self.empty,
                [("a" * 40, snapshot("2026-12-05T02:00:00"))],
            )
