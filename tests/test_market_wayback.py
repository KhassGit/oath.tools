"""Archived timestamps and raw ask prices stay separate from the live market."""

import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from market_wayback import record_wayback

LEAGUE = "am2-sc-trade"
NOW = dt.datetime.fromisoformat("2026-12-05T05:33:21.489323+00:00")
INDEX = {"capped": False}


def item():
    return {
        "id": "listing-secret",
        "seller": "hidden-hero",
        "seller_code": "hidden-code",
        "base": "ring",
        "rarity": "Magic",
        "listed_at": "2026-12-05T05:14:22+00:00",
        "item_level": 84,
        "price_gold": 7,
        "price_resources": {"gloomsilver": 4},
        "item": {"count": 2, "mod": "not-allowed"},
    }


class MarketWaybackTests(unittest.TestCase):
    def setUp(self):
        self.base = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.folder = self.base / "wayback-v1"

    def read(self, file):
        return json.loads((self.folder / file).read_bytes())

    def test_only_allowlisted_fields_including_raw_per_lot_prices_and_time(self):
        self.assertTrue(
            record_wayback(
                self.base, LEAGUE, NOW, INDEX, {"first": item(), "second": item()}
            )
        )
        entry = self.read("index.json")["snapshots"][0]
        self.assertEqual(NOW.isoformat(), entry["time"])
        file = entry["key"] + ".json"
        data = self.read(file)
        self.assertEqual(
            [
                [
                    "ring",
                    "",
                    "Magic",
                    "",
                    2,
                    84,
                    item()["listed_at"],
                    {"gold": 7, "gloomsilver": 4},
                ]
            ]
            * 2,
            data["rows"],
        )
        raw = (self.folder / file).read_text()
        for private in (
            "listing-secret",
            "hidden-hero",
            "hidden-code",
            "not-allowed",
            "first",
            "second",
        ):
            self.assertNotIn(private, raw)

    def test_public_equipment_zero_stack_count_means_one(self):
        equipment = {**item(), "item": {"count": 0}}
        self.assertTrue(
            record_wayback(self.base, LEAGUE, NOW, INDEX, {"first": equipment})
        )
        [entry] = self.read("index.json")["snapshots"]
        self.assertEqual(self.read(entry["key"] + ".json")["rows"][0][4], 1)

    def test_only_latest_in_hour_and_no_missing_hours_fabricated(self):
        times = [NOW, NOW + dt.timedelta(minutes=5), NOW + dt.timedelta(hours=3)]
        for time in times:
            self.assertTrue(record_wayback(self.base, LEAGUE, time, INDEX, {}))
        entries = self.read("index.json")["snapshots"]
        self.assertEqual(
            [time.isoformat() for time in reversed(times[1:])],
            [e["time"] for e in entries],
        )
        self.assertEqual(2, len(list(self.folder.glob("*Z.json"))))
        self.assertFalse(record_wayback(self.base, LEAGUE, NOW, INDEX, {}))
        self.assertFalse(
            record_wayback(self.base, "am2-hc-trade", times[-1], INDEX, {})
        )

    def test_older_hours_collapse_to_latest_observation_per_utc_day(self):
        day0_old = NOW
        day0_latest = NOW + dt.timedelta(hours=12)
        day1_old = NOW + dt.timedelta(days=1, hours=2)
        day1_latest = NOW + dt.timedelta(days=1, hours=13)
        day4_latest = NOW + dt.timedelta(days=4, hours=7)
        for time in (day0_old, day0_latest, day1_old, day1_latest, day4_latest):
            self.assertTrue(record_wayback(self.base, LEAGUE, time, INDEX, {}))
        self.assertEqual(
            [x.isoformat() for x in (day4_latest, day1_latest, day0_latest)],
            [record["time"] for record in self.read("index.json")["snapshots"]],
        )
        self.assertEqual(3, len(list(self.folder.glob("*Z.json"))))

    def test_expired_index_and_data_pruned_and_partial_capture_marked(self):
        self.assertTrue(record_wayback(self.base, LEAGUE, NOW, INDEX, {}))
        self.assertTrue(
            record_wayback(
                self.base,
                LEAGUE,
                NOW + dt.timedelta(days=30),
                {"capped": True},
                {"first": {**item(), "base": ""}},
            )
        )
        [entry] = self.read("index.json")["snapshots"]
        self.assertTrue(entry["capped"])
        self.assertEqual((0, 1), (entry["count"], entry["omitted"]))
        self.assertEqual(1, len(list(self.folder.glob("*Z.json"))))

    def test_oversize_keeps_previous_valid_archive(self):
        self.assertTrue(record_wayback(self.base, LEAGUE, NOW, INDEX, {}))
        prior = (self.folder / "index.json").read_bytes()
        with patch("market_wayback.MAX_BYTES", 5):
            self.assertFalse(
                record_wayback(
                    self.base,
                    LEAGUE,
                    NOW + dt.timedelta(hours=1),
                    INDEX,
                    {"first": item()},
                )
            )
        self.assertEqual(prior, (self.folder / "index.json").read_bytes())


if __name__ == "__main__":
    unittest.main()
