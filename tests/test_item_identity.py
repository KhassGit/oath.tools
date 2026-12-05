import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

if sys.platform == "win32":
    import catalog
else:
    # Only the Windows registry module is isolated; catalog files are real.
    with patch.dict(sys.modules, {"winreg": object()}):
        import catalog

from clipboard_item import parse_item
from item_identity import load_identity_history


class ItemIdentity(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.folder = self.home / "Data" / "Items"
        self.folder.mkdir(parents=True)
        self.enterContext(patch.object(catalog, "item_dir", return_value=self.folder))
        self.enterContext(patch.dict(os.environ, {"LOCALAPPDATA": str(self.home)}))
        self.saved = self.home / "BrokenOathPricecheck/item-identity-v1.json"

    def write_catalog(self, base_name, unique_name, base="fixture_coat"):
        (self.folder / "item_bases.json").write_text(
            json.dumps(
                {
                    "bases": [
                        {
                            "Id": base,
                            "Name": base_name,
                            "Slot": "Chest",
                            "TypeName": "Chest",
                        },
                    ]
                }
            )
        )
        (self.folder / "uniques.json").write_text(
            json.dumps(
                {
                    "uniques": [
                        {"Id": "fixture_red", "Name": unique_name, "BaseId": base},
                    ]
                }
            )
        )

    def parse(self, sample, tables):
        bases, uniques, _ = tables
        return parse_item(
            sample,
            bases,
            uniques,
            catalog.BASE_IMPLICITS,
            catalog.BASE_FILTERS,
            base_types=catalog.BASE_TYPES,
            base_aliases=catalog.BASE_NAME_ALIASES,
            unique_aliases=catalog.UNIQUE_NAME_ALIASES,
        )

    def test_patch_rename_keeps_old_clipboard_and_new_canonical_name(self):
        self.write_catalog("Old Hide Coat", "Original Warden")
        catalog.load()
        self.write_catalog("Fresh Hide Coat", "Restyled Warden")
        current = catalog.load()
        self.assertEqual(current[0]["fixture_coat"], "Fresh Hide Coat")
        self.assertEqual(current[1]["fixture_red"][0], "Restyled Warden")
        for title, name in (
            ("Original Warden", "Old Hide Coat"),
            ("Restyled Warden", "Fresh Hide Coat"),
        ):
            item = self.parse(f"{title}\n{name} · Unique Chest", current)
            self.assertEqual(item[:3], ("fixture_coat", "fixture_red", "Unique"))
        self.assertEqual(
            load_identity_history(self.saved)[0],
            {
                ("fixture_coat", "Old Hide Coat", "Chest", "Chest"),
                ("fixture_coat", "Fresh Hide Coat", "Chest", "Chest"),
            },
        )

    def test_broken_installed_schema_keeps_known_identity_without_stale_mods(self):
        self.write_catalog("Old Hide Coat", "Original Warden")
        catalog.load()
        self.write_catalog("Broken New Name", "Broken New Unique")
        # Fail after the local loader has touched its tables; do not keep partial data.
        (self.folder / "uniques.json").write_text(
            json.dumps({"uniques": [{"Id": "bad"}]})
        )
        fallback = catalog.load()
        item = self.parse("Original Warden\nOld Hide Coat · Unique Chest", fallback)
        self.assertEqual(item[:3], ("fixture_coat", "fixture_red", "Unique"))
        self.assertEqual(catalog.CATALOG_MODE, "saved")
        self.assertFalse(fallback[2])
        self.assertNotIn("Broken New Name", catalog.BASE_NAME_ALIASES["fixture_coat"])
        self.assertIn("ct_poison_prismatic_ring", fallback[0])

    def test_unknown_history_schema_uses_bundled_identity_without_guessing(self):
        self.saved.parent.mkdir()
        self.saved.write_text(
            '{"schema":999,"bases":[["fake","Fake","Ring","Ring"]],"uniques":[]}'
        )
        fallback = catalog.load()
        self.assertNotIn("fake", fallback[0])
        self.assertIsNone(self.parse("Fake\nRarity: Magic · Ring", fallback))
        self.assertEqual(
            self.parse(
                "Core Touched Prismatic Ring of Strength\nRarity: Magic · Ring",
                fallback,
            )[0],
            "ct_poison_prismatic_ring",
        )


if __name__ == "__main__":
    unittest.main()
