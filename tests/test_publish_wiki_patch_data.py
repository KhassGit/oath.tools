import contextlib
import io
import json
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from threading import Barrier, Lock
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import publish_wiki_patch_data as publisher
from publish_wiki_patch_data import (
    TABLES,
    IncompatibleArchiveRules,
    history_pairs,
    plan,
    publication,
    stage_history,
    verify_history,
)
from test_build_wiki_patch_data import archive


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

    def test_v2_metadata_with_legacy_tables_remains_comparable(self):
        version = {**self.version, "schema": 2, "game_build": 103, "patch": "103"}
        self.assertEqual(plan(version, self.index, None, self.baseline), (102, 103))
        for wrong in ({"game_build": 104}, {"patch": "104"}, {"schema": "2"}):
            with (
                self.subTest(wrong=wrong),
                self.assertRaisesRegex(ValueError, "not converged"),
            ):
                plan({**version, **wrong}, self.index, None, self.baseline)

    def test_real_v2_rules_and_retired_late2_are_never_published_as_legacy(self):
        fixture = json.loads(
            (
                Path(__file__).with_name("fixtures") / "official-metadata-125.json"
            ).read_text(encoding="utf-8")
        )
        version, index = fixture["version"], fixture["index"]
        with self.assertRaisesRegex(IncompatibleArchiveRules, "late2 is retired"):
            plan(version, index, (123, 124), self.baseline)
        for wrong in (
            {"rules_version": 3},
            {"retired_files": []},
            {"build_pending": True},
        ):
            with (
                self.subTest(wrong=wrong),
                self.assertRaisesRegex(ValueError, "not converged"),
            ):
                plan(version, {**index, **wrong}, (123, 124), self.baseline)

    def test_cli_retains_previous_archive_without_staging_on_rules_v2(self):
        fixture_path = (
            Path(__file__).with_name("fixtures") / "official-metadata-125.json"
        )
        fixture = json.loads(fixture_path.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as folder:
            staged = Path(folder) / "staged"
            stdout, stderr = io.StringIO(), io.StringIO()
            with (
                patch.object(publisher, "publication", return_value=(123, 124)),
                patch.object(
                    publisher,
                    "read_document",
                    side_effect=[fixture["version"], fixture["index"]],
                ),
                patch.object(publisher, "stage_history") as stage,
                patch.object(
                    sys,
                    "argv",
                    ["publish_wiki_patch_data.py", "--stage-history", str(staged)],
                ),
                contextlib.redirect_stdout(stdout),
                contextlib.redirect_stderr(stderr),
            ):
                publisher.main()
            stage.assert_not_called()
            self.assertFalse(staged.exists())
            self.assertEqual(stdout.getvalue(), "")
            self.assertIn("Retaining the last verified archive", stderr.getvalue())

    def test_bounded_history_keeps_aggregate_and_consecutive_builds(self):
        self.assertEqual(history_pairs((113, 114)), ((113, 114),))
        self.assertEqual(
            history_pairs((112, 115)), ((112, 115), (112, 113), (113, 114), (114, 115))
        )
        self.assertEqual(history_pairs((110, 115)), ((110, 115),))

    def test_stage_and_verify_exact_adjacent_records_without_refetching(self):
        calls = Counter()

        def fetch(build, name):
            calls[build, name] += 1
            data = archive(build)[name]
            if name == "skills.json":
                data["skills"][0]["Cooldown"] = build
            return data

        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder) / "staged"
            stage_history(directory, (112, 114), fetch=fetch)
            verify_history(directory, (112, 114))
            self.assertEqual(len(calls), 3 * len(set().union(*TABLES.values())))
            self.assertEqual(set(calls.values()), {1})

            exact = directory / "113-114.json"
            payload = json.loads(exact.read_bytes())
            self.assertEqual(payload["totalChanges"], 1)
            self.assertEqual(
                [(row["before"], row["after"]) for row in payload["changes"]],
                [(113, 114)],
            )
            (directory / "other.json").touch()
            with self.assertRaisesRegex(ValueError, "Wrong set"):
                verify_history(directory, (112, 114))
            (directory / "other.json").unlink()

            exact.write_bytes((directory / "112-114.json").read_bytes())
            with self.assertRaisesRegex(ValueError, "Wrong official build pair"):
                verify_history(directory, (112, 114))
            exact.unlink()
            with self.assertRaisesRegex(ValueError, "Wrong set"):
                verify_history(directory, (112, 114))

    def test_bounded_history_prefetches_at_most_two_builds(self):
        overlap = Barrier(2, timeout=1)
        lock = Lock()
        active = peak = 0

        def fetch(build, name):
            nonlocal active, peak
            with lock:
                active += 1
                peak = max(peak, active)
            try:
                # The first read in each of four builds must have a peer.
                if name == "skills.json":
                    overlap.wait()
                return archive(build)[name]
            finally:
                with lock:
                    active -= 1

        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder) / "staged"
            stage_history(directory, (112, 115), fetch=fetch)
            verify_history(directory, (112, 115))
        self.assertEqual(peak, 2)

    def test_unavailable_intermediate_archive_does_not_stage_latest(self):
        def fetch(build, name):
            if build == 113:
                raise ValueError("archive unavailable")
            return archive(build)[name]

        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder) / "staged"
            with self.assertRaisesRegex(ValueError, "archive unavailable"):
                stage_history(directory, (112, 114), fetch=fetch)
            self.assertFalse(directory.exists())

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
