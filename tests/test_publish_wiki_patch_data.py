import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from publish_wiki_patch_data import TABLES, plan, publication


class WikiPatchPublicationTest(unittest.TestCase):
    def setUp(self):
        self.baseline = {"game_build": 102}
        self.version = {"schema": 1, "game_data": {"game_build": 103, "patch": "103"}}
        self.index = {
            "schema": 2,
            "game_build": 103,
            "hotfix": 0,
            "patch": "103",
            "archive": "v1/static/b103",
            "build_pending": False,
            "data_hash": "774a4feac443a24f",
            "files": sorted(set().union(*TABLES.values())),
            "game_data_updated_at": "2026-12-05T12:36:20Z",
        }

    def test_build_archive_baseline_and_hotfix_distinction(self):
        self.assertEqual(
            plan(self.version, self.index, None, self.baseline), (102, 103)
        )
        self.index["hotfix"] = 1
        self.assertIsNone(plan(self.version, self.index, (102, 103), self.baseline))
        with self.assertRaisesRegex(ValueError, "regress"):
            plan(self.version, self.index, (103, 104), self.baseline)

    def test_unsettled_or_untrusted_archive_path_is_rejected(self):
        self.version["game_data"]["game_build"] = 102
        with self.assertRaisesRegex(ValueError, "not converged"):
            plan(self.version, self.index, None, self.baseline)
        self.version["game_data"]["game_build"] = 103
        self.index["archive"] = "v1/static/b70"
        with self.assertRaisesRegex(ValueError, "not converged"):
            plan(self.version, self.index, None, self.baseline)

    def test_pending_incomplete_or_stale_metadata_is_rejected(self):
        for changed in (
            {"build_pending": True},
            {"files": ["skills.json"]},
            {"data_hash": "invalid"},
        ):
            with (
                self.subTest(changed=changed),
                self.assertRaisesRegex(ValueError, "not converged"),
            ):
                plan(self.version, {**self.index, **changed}, None, self.baseline)
        with self.assertRaisesRegex(ValueError, "regress"):
            plan(
                self.version,
                self.index,
                None,
                {**self.baseline, "game_data_updated_at": "2026-12-06T00:00:00Z"},
            )

    def test_checked_file_uses_fixed_official_archive_paths(self):
        item = {
            "schema": "patch-data-v1",
            "source": "official-game-archive",
            "granularity": "archive-endpoints",
            "from": {
                "build": 102,
                "url": "https://api.playbrokenoath.com/v1/static/b102/game_data/",
                "hotfix": None,
            },
            "to": {
                "build": 103,
                "url": "https://api.playbrokenoath.com/v1/static/b103/game_data/",
                "hotfix": None,
            },
            "changes": [
                {
                    "table": "skills",
                    "file": "late2.json",
                    "id": "winter_orb",
                    "field": "From",
                    "before": 18,
                    "after": 13,
                }
            ],
            "totalChanges": 1,
            "truncated": False,
        }
        with tempfile.TemporaryDirectory() as folder:
            entry = Path(folder) / "patch-data-v1.json"
            entry.write_text(json.dumps(item), encoding="utf-8")
            self.assertEqual(publication(entry), (102, 103))
            item["changes"][0].update(before="", after="New explanation")
            entry.write_text(json.dumps(item), encoding="utf-8")
            self.assertEqual(publication(entry), (102, 103))
            for invalid in ("a" * 601, "\u202e disguised direction", "😀" * 301):
                item["changes"][0]["after"] = invalid
                entry.write_text(json.dumps(item), encoding="utf-8")
                with self.assertRaisesRegex(
                    ValueError, "Malformed archive comparison row"
                ):
                    publication(entry)
            item["changes"][0].update(before=True, after=1)
            entry.write_text(json.dumps(item), encoding="utf-8")
            self.assertEqual(publication(entry), (102, 103))
            item["changes"] *= 2
            item["totalChanges"] = 2
            entry.write_text(json.dumps(item), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                publication(entry)
            item["changes"] = item["changes"][:1]
            item["totalChanges"] = 1
            item["to"]["url"] = "https://elsewhere.invalid/103/"
            entry.write_text(json.dumps(item), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "archive URL"):
                publication(entry)
