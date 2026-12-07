import hashlib
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, Mock, patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ladder_sim import (
    capture_provenance,
    is_builder_bundle,
    read_sim_profile,
    record_estimates,
    simulate,
)


class LadderProvenance(unittest.TestCase):
    def test_records_the_script_bytes_and_data_actually_loaded(self):
        bundle = Mock(
            url="https://builder.lilshrimper.dev/app.js?v=691",
            ok=True,
            request=SimpleNamespace(resource_type="script"),
        )
        bundle.body.return_value = b"builder script"
        page = Mock()
        page.evaluate.return_value = {
            "schema": 34,
            "apiBuild": 102,
            "steamBuild": "26617933",
            "filesAt": "2026-12-04T12:23:09Z",
            "json": '{"apiBuild":102}',
        }
        self.assertTrue(is_builder_bundle(bundle))
        metadata = capture_provenance(page, [bundle])
        self.assertEqual(
            metadata["script"]["sha256"], hashlib.sha256(b"builder script").hexdigest()
        )
        self.assertEqual(metadata["game_data"]["apiBuild"], 102)
        self.assertEqual(
            metadata["game_data"]["sha256"],
            hashlib.sha256(b'{"apiBuild":102}').hexdigest(),
        )
        self.assertNotIn("json", metadata["game_data"])

    def test_missing_revision_is_not_guessed_from_live_ladder_or_profile(self):
        unrelated = Mock(
            url="https://example.com/app.js?v=691",
            ok=True,
            request=SimpleNamespace(resource_type="script"),
        )
        self.assertFalse(is_builder_bundle(unrelated))
        page = Mock()
        page.evaluate.return_value = None
        self.assertEqual(
            capture_provenance(page, [unrelated, unrelated]),
            {"script": None, "game_data": None},
        )

    def test_keeps_profile_version_separate_and_replaces_old_sim_metadata(self):
        ladder = {
            "sim_provenance": "old",
            "heroes": [
                {
                    "hero": "known",
                    "guardian_dps_median": 77,
                    "rupture_level": 42,
                    "updated_at": "different-from-input",
                },
                {"hero": "unknown"},
                {
                    "hero": "no-estimate",
                    "sim_profile_saved_on_build": 90,
                    "sim_context": {"profile_updated_at": "old"},
                    "sim_skill_damage": {"old": {"dps": 50, "by_type": None}},
                },
            ],
        }
        provenance = {"script": None, "game_data": {"apiBuild": 102}}
        record_estimates(
            ladder,
            {
                "known": (
                    120,
                    "arc",
                    20,
                    {},
                    {"arc": {"dps": 120, "by_type": {"Lightning": 120}}},
                ),
                "unknown": (95, "wave", None, {}),
            },
            {"known": 99},
            provenance,
            {"known": "2026-12-05T11:00:00Z"},
        )
        self.assertEqual(ladder["sim_provenance"], provenance)
        known, unknown, missing = ladder["heroes"]
        self.assertEqual(known["sim_profile_saved_on_build"], 99)
        self.assertEqual(known["guardian_dps_median"], 77)
        self.assertIsNone(unknown["sim_profile_saved_on_build"])
        self.assertNotIn("sim_profile_saved_on_build", missing)
        self.assertEqual(
            known["sim_context"],
            {"profile_updated_at": "2026-12-05T11:00:00Z", "rupture_level": 42},
        )
        self.assertIsNone(unknown["sim_context"]["profile_updated_at"])
        self.assertNotIn("sim_context", missing)
        self.assertEqual(
            known["sim_skill_damage"]["arc"]["by_type"], {"Lightning": 120}
        )
        self.assertNotIn("sim_skill_damage", unknown)
        self.assertNotIn("sim_skill_damage", missing)


class LadderProfileIsolation(unittest.TestCase):
    def test_unavailable_middle_profile_does_not_clear_other_estimates(self):
        league = "am2-sc-trade"
        heroes = [
            {"hero": uid, "has_build": True, "build": uid}
            for uid in ("first", "unavailable", "last")
        ]

        def read(uid):
            if uid == "unavailable":
                raise HTTPError(uid, 503, "upstream unavailable", None, None)
            return {"hero": uid, "league": league, "build": {"skills": []}}

        def evaluate(expression, batch=None):
            if batch is None:
                return {"apiBuild": 105, "json": '{"apiBuild":105}'}
            return [[hero["hero"], 500, "arc", 20, {}] for hero in batch]

        playwright = SimpleNamespace(Error=RuntimeError, sync_playwright=MagicMock())
        with (
            tempfile.TemporaryDirectory() as folder,
            patch("ladder_sim.read", side_effect=read),
            patch.dict(sys.modules, {"playwright.sync_api": playwright}),
            redirect_stdout(io.StringIO()) as output,
        ):
            session = playwright.sync_playwright.return_value.__enter__.return_value
            chromium = session.chromium
            page = chromium.launch.return_value.new_page.return_value
            page.evaluate.side_effect = evaluate
            index = Path(folder) / "ladder.json"
            index.write_text(json.dumps({"league": league, "heroes": heroes}))
            simulate(folder)
            result = json.loads(index.read_text())

        self.assertEqual(
            [hero["sim_dps"] for hero in result["heroes"]], [500, None, 500]
        )
        self.assertEqual(result["sim_provenance"]["game_data"]["apiBuild"], 105)
        self.assertIn("Skipped 1/3 profiles (unavailable: 1)", output.getvalue())

    def test_rejects_mismatched_response_identity_and_transient_errors(self):
        hero = {"hero": "expected", "build": "profile.json"}
        league = "am2-hc-trade"
        for response, reason in (
            ({"hero": "wrong", "league": league, "build": {}}, "unverified"),
            ({"hero": "expected", "league": "other", "build": {}}, "unverified"),
            ({"hero": "expected", "league": league, "build": []}, "unverified"),
            (TimeoutError(), "unavailable"),
            (HTTPError("profile", 404, "missing", None, None), "not found"),
        ):
            with self.subTest(response=response), patch("ladder_sim.read") as read:
                if isinstance(response, Exception):
                    read.side_effect = response
                else:
                    read.return_value = response
                self.assertEqual(read_sim_profile(hero, league), (None, reason))
