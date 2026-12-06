import hashlib
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ladder_sim import capture_provenance, is_builder_bundle, record_estimates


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
