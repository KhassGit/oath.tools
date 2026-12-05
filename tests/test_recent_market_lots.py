import sys
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

from recent_market_lots import MAX_RECENT_LOTS, RecentMarketLots

BASE = datetime(2026, 12, 5, 18, tzinfo=UTC)


def snapshot(minutes, ids, capped=False, league="am2-sc-trade", start="2026-12-04"):
    instant = BASE + timedelta(minutes=minutes)
    rows = [[*([None] * 9), [key, "item", []]] for key in ids]
    return [instant.isoformat(), rows, capped, league, start]


class RecentLots(unittest.TestCase):
    def setUp(self):
        self.recent = RecentMarketLots()

    def visible(self, minutes):
        return [
            row[9][0]
            for row, _ in self.recent.visible(BASE + timedelta(minutes=minutes))
        ]

    def test_expiry_counts_from_first_complete_snapshot_that_did_not_show_the_ask(self):
        self.recent.observe(
            snapshot(0, ["a", "b"]), snapshot(5, ["b"]), BASE + timedelta(minutes=5)
        )
        self.assertEqual(self.visible(5), ["a"])
        self.assertEqual(
            self.recent.visible(BASE + timedelta(minutes=5))[0][1], snapshot(5, [])[0]
        )
        self.recent.observe(
            snapshot(5, ["b"]), snapshot(10, ["b"]), BASE + timedelta(minutes=10)
        )
        self.assertEqual(self.visible(34), ["a"])
        self.assertEqual(self.visible(35), [])

    def test_returning_offer_is_removed_from_recent_absences(self):
        self.recent.observe(
            snapshot(0, ["item"]), snapshot(5, []), BASE + timedelta(minutes=5)
        )
        self.recent.observe(
            snapshot(5, []), snapshot(10, ["item"]), BASE + timedelta(minutes=10)
        )
        self.assertEqual(self.visible(10), [])

    def test_same_revision_correction_prunes_present_offers_but_never_creates_absence(
        self,
    ):
        self.recent.observe(
            snapshot(0, ["a", "b"]), snapshot(5, ["b"]), BASE + timedelta(minutes=5)
        )
        self.recent.observe(
            snapshot(5, ["b"]), snapshot(5, ["a"]), BASE + timedelta(minutes=6)
        )
        self.assertEqual(self.visible(6), [])

    def test_capped_stale_and_foreign_snapshots_do_not_invent_removed_offers(self):
        for before, after in (
            (snapshot(0, ["a"]), snapshot(5, [], True)),
            (snapshot(0, ["a"]), snapshot(5, [], None)),
            (snapshot(0, ["a"], True), snapshot(5, [])),
            (snapshot(0, ["a"]), snapshot(20, [])),
            (snapshot(4, ["a"]), snapshot(2, [])),
            (snapshot(0, ["a"]), snapshot(5, [], league="am2-hc-trade")),
            (snapshot(0, ["a"]), snapshot(5, [], start="2026-12-05")),
        ):
            with self.subTest(before=before[0], after=after[0]):
                self.recent.observe(before, after, datetime.fromisoformat(after[0]))
                self.assertEqual(self.visible(25), [])

    def test_process_memory_is_bounded(self):
        self.recent.observe(
            snapshot(0, [str(i) for i in range(2 * MAX_RECENT_LOTS)]),
            snapshot(5, []),
            BASE + timedelta(minutes=5),
        )
        self.assertEqual(len(self.visible(5)), MAX_RECENT_LOTS)


if __name__ == "__main__":
    unittest.main()
