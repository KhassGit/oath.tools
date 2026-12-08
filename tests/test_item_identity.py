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

    def write_catalog(self, base_name, unique_name, base="fixture_coat", high=25):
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

        (self.folder / "stat_text.json").write_text(
            json.dumps(
                {"texts": [{"Key": "Life.Base", "Text": "+{v} to maximum Life"}]}
            )
        )
        (self.folder / "affixes.json").write_text(
            json.dumps(
                {
                    "affixes": [
                        {
                            "Id": "fixture_life",
                            "Type": "Prefix",
                            "Mod": {"Stat": "Life", "Mode": "Base"},
                            "Tiers": [{"Min": 1, "Max": high}],
                        }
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

    def test_incomplete_game_update_does_not_enable_installed_affix_ranges(self):
        self.write_catalog("Old Hide Coat", "Original Warden")
        catalog.load()
        self.write_catalog("Unfinished New Coat", "New Warden")
        (self.folder / "affixes.json").write_text('{"affixes":[]}')
        fallback = catalog.load()
        self.assertEqual(catalog.CATALOG_MODE, "saved")
        self.assertFalse(catalog.AFFIX_DEFS)
        item = self.parse("Original Warden\nOld Hide Coat · Unique Chest", fallback)
        self.assertEqual(item[:3], ("fixture_coat", "fixture_red", "Unique"))
        self.assertNotIn(
            "Unfinished New Coat", catalog.BASE_NAME_ALIASES["fixture_coat"]
        )

    def test_changed_files_during_load_are_not_treated_as_one_catalog(self):
        self.write_catalog("Old Hide Coat", "Original Warden")
        catalog.load()
        self.write_catalog("Unfinished New Coat", "New Warden")
        original = catalog._load_installed

        def loading_update(folder):
            tables = original(folder)
            (folder / "affixes.json").write_text('{"affixes":[]}')
            return tables

        with patch.object(catalog, "_load_installed", side_effect=loading_update):
            fallback = catalog.load()
        self.assertEqual(catalog.CATALOG_MODE, "saved")
        self.assertFalse(catalog.AFFIX_DEFS)
        self.assertEqual(fallback[0]["fixture_coat"], "Old Hide Coat")

    def test_running_scan_detects_changed_affixes_without_a_patch_number_change(self):
        self.write_catalog("Old Hide Coat", "Original Warden")
        catalog.load()
        self.assertTrue(catalog.catalog_is_current())
        self.write_catalog("Old Hide Coat", "Original Warden", high=500)
        self.assertFalse(catalog.catalog_is_current())
        catalog.load()
        self.assertTrue(catalog.catalog_is_current())
        self.assertEqual(catalog.AFFIX_DEFS["fixture_life"]["Tiers"][0]["Max"], 500)

    def test_steam_paused_download_never_activates_mixed_tables(self):
        apps = self.home / "steamapps"
        self.folder = apps / "common/Broken Oath/BrokenOath/Data/Items"
        self.folder.mkdir(parents=True)
        self.enterContext(patch.object(catalog, "item_dir", return_value=self.folder))
        manifest = apps / "appmanifest_5452900.acf"

        def report(build, state):
            manifest.write_text(
                f'"installdir" "Broken Oath"\n"buildid" "{build}"\n"StateFlags" "{state}"\n'
            )

        report(20, 4)
        self.write_catalog("Old Hide Coat", "Original Warden")
        catalog.load()
        self.assertTrue(catalog.catalog_is_current())
        reload = catalog.CatalogReload()
        report(20, 1026)
        self.write_catalog("New Hide Coat", "Restyled Warden", high=44)
        self.assertFalse(catalog.catalog_is_current())
        self.assertIsNone(reload.poll(0))
        self.assertIsNone(reload.poll(600))
        self.assertEqual(catalog.AFFIX_DEFS["fixture_life"]["Tiers"][0]["Max"], 25)
        report(21, 4)
        self.assertIsNone(reload.poll(601))
        self.assertIsNone(reload.poll(602))
        self.assertIsNone(reload.poll(603, can_replace=False))
        recovered = reload.poll(604)
        self.assertEqual(recovered[0]["fixture_coat"], "New Hide Coat")
        self.assertTrue(catalog.catalog_is_current())
        self.assertEqual(catalog.AFFIX_DEFS["fixture_life"]["Tiers"][0]["Max"], 44)
        self.assertIsNone(reload.poll(620))

    def test_steam_playtest_requires_its_own_completed_manifest(self):
        apps = self.home / "steamapps"
        self.folder = apps / "common/Broken Oath Playtest/BrokenOath/Data/Items"
        self.folder.mkdir(parents=True)
        self.enterContext(patch.object(catalog, "item_dir", return_value=self.folder))
        self.write_catalog("Playtest Coat", "Playtest Warden", high=44)
        (apps / "appmanifest_5452900.acf").write_text(
            '"appid" "5452900"\n"installdir" "Broken Oath"\n'
            '"buildid" "90"\n"StateFlags" "4"\n',
            encoding="utf-8",
        )
        catalog.load()
        self.assertNotIn("fixture_life", catalog.AFFIX_DEFS)
        self.assertFalse(catalog.catalog_is_current())

        manifest = apps / "appmanifest_5461470.acf"

        def report(app_id="5461470", name="Broken Oath Playtest", state=4):
            manifest.write_text(
                f'"appid" "{app_id}"\n"installdir" "{name}"\n'
                f'"buildid" "91"\n"StateFlags" "{state}"\n',
                encoding="utf-8",
            )

        for fields in ({"app_id": "5452900"}, {"name": "Broken Oath"}, {"state": 1026}):
            with self.subTest(fields=fields):
                report(**fields)
                catalog.load()
                self.assertFalse(catalog.catalog_is_current())
                self.assertNotIn("fixture_life", catalog.AFFIX_DEFS)

        report()
        bases, _, _ = catalog.load()
        self.assertEqual(bases["fixture_coat"], "Playtest Coat")
        self.assertEqual(catalog.AFFIX_DEFS["fixture_life"]["Tiers"][0]["Max"], 44)
        self.assertTrue(catalog.catalog_is_current())
        report(state=1026)
        self.assertFalse(catalog.catalog_is_current())

    def test_hot_reload_rejects_bad_tier_preserves_identity_and_retries_after_repair(
        self,
    ):
        self.write_catalog("Old Hide Coat", "Original Warden")
        catalog.load()
        affixes = self.folder / "affixes.json"
        old = json.loads(affixes.read_text())
        old["affixes"][0]["Tiers"] = [{"Min": 1, "Max": 20, "Min2": 1}]
        affixes.write_text(json.dumps(old))
        reload = catalog.CatalogReload()
        self.assertIsNone(reload.poll(0))
        self.assertIsNone(reload.poll(3))
        self.assertFalse(catalog.catalog_is_current())
        self.assertEqual(catalog.BASE_NAME_ALIASES["fixture_coat"], {"Old Hide Coat"})
        self.assertEqual(catalog.AFFIX_DEFS["fixture_life"]["Tiers"][0]["Max"], 25)
        self.write_catalog("New Hide Coat", "Restyled Warden", high=40)
        self.assertIsNone(reload.poll(3.1))
        self.assertIsNotNone(reload.poll(5.2))
        self.assertTrue(catalog.catalog_is_current())

    def test_hot_reload_recovers_when_no_game_catalog_was_available_at_start(self):
        catalog.load()
        self.assertFalse(catalog.catalog_is_current())
        reload = catalog.CatalogReload()
        self.assertIsNone(reload.poll(100))
        self.write_catalog("Fresh Hide Coat", "Warden", high=42)
        self.assertIsNone(reload.poll(101))
        self.assertIsNotNone(reload.poll(103))
        self.assertTrue(catalog.catalog_is_current())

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
