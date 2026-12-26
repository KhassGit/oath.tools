"""Offline regression checks for the public game metadata watcher."""

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from game_data_monitor import game_signal, news_signal
from pricecheck_catalog_diff import compare


class PublicMonitorTest(unittest.TestCase):
    def setUp(self):
        self.baseline = {
            "game_build": 102,
            "game_data_updated_at": "2026-12-04T16:17:59Z",
            "steam_date": 5,
            "steam_gid": "123456789",
        }
        self.version = {
            "schema": 1,
            "generated_at": "2026-12-05T05:33:19Z",
            "game_data": {"game_build": 102, "patch": "102"},
        }
        self.index = {
            "schema": 2,
            "game_build": 102,
            "patch": "102",
            "files": ["passive_tree.json"],
            "game_data_updated_at": self.baseline["game_data_updated_at"],
        }

    def test_real_v2_metadata_detects_patch_but_does_not_run_legacy_audit(self):
        fixture = json.loads(
            (
                Path(__file__).with_name("fixtures") / "official-metadata-125.json"
            ).read_text(encoding="utf-8")
        )
        version, index = fixture["version"], fixture["index"]
        signal = game_signal(version, index, self.baseline)
        self.assertIn("build 125", signal["title"])
        self.assertIn("No legacy Price Check archive audit", signal["body"])
        self.assertEqual(signal["price_check_builds"], [])
        for schema in (True, 1.0, "2", 3, None):
            with (
                self.subTest(schema=schema),
                self.assertRaisesRegex(ValueError, "schema"),
            ):
                game_signal({**version, "schema": schema}, index, self.baseline)
        for wrong in (
            {"game_build": 124},
            {"game_build": 125.0},
            {"patch": "124"},
            {"game_data": {"game_build": 124, "patch": "125"}},
        ):
            with (
                self.subTest(wrong=wrong),
                self.assertRaisesRegex(ValueError, "same patch"),
            ):
                game_signal({**version, **wrong}, index, self.baseline)
        with self.assertRaisesRegex(ValueError, "same patch"):
            game_signal(version, {**index, "build_pending": True}, self.baseline)

    def test_hotfix_and_volatile_timestamp(self):
        self.assertIsNone(game_signal(self.version, self.index, self.baseline))
        self.index["game_data_updated_at"] = "2026-12-04T18:17:59Z"
        self.assertIn(
            "build 102, 20261204T181759Z",
            game_signal(self.version, self.index, self.baseline)["title"],
        )

    def test_price_check_builds_use_the_accepted_previous_revision(self):
        self.version["game_data"] = {"game_build": 103, "patch": "103"}
        self.index.update(game_build=103, patch="103", changes_vs_build=70)
        signal = game_signal(self.version, self.index, self.baseline)
        self.assertEqual(signal["price_check_builds"], [102, 103])
        self.assertIn("clipboard exports", signal["body"])

    def test_catalog_diff_distinguishes_identity_and_variant_changes(self):
        before = {
            "lantern": {"Name": "Old", "BaseId": "amulet"},
            "ring": {"Implicits": [1]},
            "gone": {},
        }
        after = {
            "lantern": {"Name": "New", "BaseId": "amulet"},
            "ring": {"Implicits": [1, 2]},
            "new": {},
        }
        self.assertEqual(compare(before, after), (1, 1, 2, 1, 1))

    def test_partial_publish_and_regression(self):
        self.index["game_build"] = 103
        with self.assertRaisesRegex(ValueError, "not on the same patch"):
            game_signal(self.version, self.index, self.baseline)
        self.index["game_build"] = 102
        self.index["game_data_updated_at"] = "2026-12-04T14:17:59Z"
        with self.assertRaisesRegex(ValueError, "regressed"):
            game_signal(self.version, self.index, self.baseline)

    def test_news_is_not_game_data_and_ignores_unofficial_posts(self):
        items = [
            {"gid": "999999999", "feedname": "unofficial", "date": 50},
            {
                "gid": "123456789",
                "feedname": "steam_community_announcements",
                "date": 5,
            },
        ]
        feed = {"appnews": {"appid": 5452900, "newsitems": items}}
        self.assertIsNone(news_signal(feed, self.baseline))
        items.append(
            {"gid": "123456791", "feedname": "steam_community_announcements", "date": 6}
        )
        signal = news_signal(feed, self.baseline)
        self.assertIn("developer announcement", signal["title"])
        self.assertIn("does not prove", signal["body"])


if __name__ == "__main__":
    unittest.main()
