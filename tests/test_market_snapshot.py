import gzip
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))
import pricecheck as p

LEAGUE = "am2-sc-trade"
STARTED = "2026-12-01T10:00:00Z"
OLD = "2026-12-05T05:30:00Z"
NEW = "2026-12-05T05:35:00Z"
PREFIX = f"market/{LEAGUE}/"


def listing(key):
    return {
        "id": key,
        "base": "prismatic_ring",
        "item": {},
        "rarity": "Magic",
        "seller": "fixture",
        "item_level": 70,
        "price_gold": 0,
        "price_resources": {"gloomsilver": 1},
    }


def response(league=LEAGUE, seen=NEW, number=2, key="listing-b", count=1):
    return {
        "league": league,
        "generated_at": seen,
        "page": number,
        "count": count,
        "listings": [listing(key)],
    }


class MarketSnapshots(unittest.TestCase):
    def setUp(self):
        cache = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(p, "CACHE", Path(cache)))
        self.enterContext(patch.object(p, "CACHE_FILE", f"market-{LEAGUE}.gz"))
        self.enterContext(patch.object(p, "MARKET_LEAGUE", LEAGUE))
        self.path = p.CACHE / p.CACHE_FILE
        self.responses = {
            "leagues.json": {
                "leagues": [{"id": LEAGUE, "starts_at": STARTED, "trade": True}]
            },
            PREFIX + "index.json": {
                "league": LEAGUE,
                "generated_at": NEW,
                "total": 2,
                "files": ["page-1.json", "page-2.json"],
            },
            PREFIX + "page-1.json": response(
                seen="2026-12-05T08:35:00+03:00", number=1, key="listing-a"
            ),
            PREFIX + "page-2.json": response(),
        }
        self.api = self.enterContext(
            patch.object(p, "get", side_effect=self.responses.__getitem__)
        )

    def save(self, data):
        self.path.write_bytes(gzip.compress(json.dumps(data).encode()))

    def test_completed_same_generation_pages_round_trip_to_disk(self):
        result = p.download([])
        self.assertEqual(result, p.read_cache())
        self.assertEqual([row[9][0] for row in result[1]], ["listing-a", "listing-b"])
        self.assertEqual((result[0], result[3]), (NEW, LEAGUE))

    def test_mixed_pages_with_same_total_cannot_replace_the_last_good_snapshot(self):
        old = [OLD, [p.compact(listing("old"))], False, LEAGUE, STARTED]
        self.save(old)
        for corrupt in (
            response(seen=OLD),
            response(league="am1-sc-trade"),
            response(number=1),
            response(count=0),
            response(key="listing-a"),
        ):
            with self.subTest(page=corrupt):
                self.responses[PREFIX + "page-2.json"] = corrupt
                with self.assertRaises(ValueError):
                    p.download(old)
                self.assertEqual(p.read_cache(), old)

    def test_a_stale_index_cannot_replace_a_newer_same_league_cache(self):
        current = [NEW, [], False, LEAGUE, STARTED]
        self.save(current)
        self.responses[PREFIX + "index.json"]["generated_at"] = OLD
        self.assertEqual(p.download(current), current)
        self.assertEqual(self.api.call_count, 2)

    def test_wrong_league_corrupt_and_legacy_caches_do_not_supply_offers(self):
        row = p.compact(listing("old"))
        for bad in (
            [NEW, [row], False, "am1-sc-trade", STARTED],
            [NEW, [row], False],
            [NEW, [row, []], False, LEAGUE, STARTED],
            ["2026-12-05T05:35:00", [row], False, LEAGUE, STARTED],
        ):
            self.save(bad)
            self.assertEqual(p.read_cache(), ["", [], False])


if __name__ == "__main__":
    unittest.main()
