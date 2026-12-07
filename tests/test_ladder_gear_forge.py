import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ladder_index import ordinary_equipment


class LadderGearForge(unittest.TestCase):
    def test_summary_separates_prices_without_changing_archive_identity(self):
        item = {"base": "Onyx", "unique": "Lantern", "rarity": "Unique"}
        equipment = ordinary_equipment(
            {
                "items": [
                    dict(item, forged=0),
                    dict(item, forged=2),
                    item,
                    dict(item, forged=False),
                ],
                "skills": [],
            },
            set(),
        )
        self.assertEqual(equipment["gear_keys"], [["onyx", "lantern", "Unique"]] * 4)
        self.assertEqual(equipment["gear_forge"], [0, 2, None, None])
