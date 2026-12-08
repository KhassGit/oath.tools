import unittest

from scripts import ladder_leagues as ll


def league(league_id, start, end, trade=True):
    return {"id": league_id, "starts_at": start, "ends_at": end, "trade": trade}


class LadderLeagueTests(unittest.TestCase):
    def test_api_documentation_example_uses_absolute_start_and_end(self):
        data = {
            "leagues": [
                league(
                    "eat-sc-trade",
                    "2026-10-18T21:00:00-04:00",
                    "2026-12-13T13:00:00-05:00",
                ),
            ],
        }
        for when, expected in [
            ("2026-10-19T00:59:59Z", []),
            ("2026-10-19T01:00:00Z", ["eat-sc-trade"]),
            ("2026-12-13T17:59:59Z", ["eat-sc-trade"]),
            ("2026-12-13T18:00:00Z", []),
        ]:
            with self.subTest(when=when):
                self.assertEqual(ll.active_trade_ids(data, ll.instant(when)), expected)

    def test_single_rollover_in_a_positive_offset(self):
        data = {
            "leagues": [
                league("old", "2026-12-08T10:00Z", "2026-12-08T11:30Z"),
                league(
                    "new",
                    "2026-12-08T14:30:00+03:00",
                    "2026-12-09T14:30:00+03:00",
                ),
                league(
                    "new-ssf",
                    "2026-12-08T14:30:00+03:00",
                    "2026-12-09T14:30:00+03:00",
                    trade=False,
                ),
                league("unknown-start", None, "2026-12-09T15:00Z"),
            ],
        }
        self.assertEqual(
            ll.active_trade_ids(data, ll.instant("2026-12-08T11:29:59Z")), ["old"]
        )
        self.assertEqual(
            ll.active_trade_ids(data, ll.instant("2026-12-08T11:30:00Z")), ["new"]
        )

    def test_rejects_naive_timestamps_and_bad_selected_ids(self):
        starts_at = "2026-12-08T09:00:00Z"
        ends_at = "2026-12-09T09:00:00Z"
        now = ll.instant("2026-12-08T12:00:00Z")
        for entry in [
            league("../other", starts_at, ends_at),
            league("valid-id", "2026-12-08T09:00:00", ends_at),
        ]:
            with self.subTest(entry=entry), self.assertRaises(ValueError):
                ll.active_trade_ids({"leagues": [entry]}, now)
