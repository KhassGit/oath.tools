"""Defensive T0 OCR must keep corroborated grown rolls, not fit the catalogue."""

import ctypes
import os
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

# The parser is platform-independent; do not touch registry/capture in these tests.
if sys.platform == "win32":
    import catalog
    import pricecheck as p
    from verify_badges import verify_badges
else:

    def no_registry(*_):
        raise OSError("no Windows registry")

    registry = types.SimpleNamespace(HKEY_CURRENT_USER=None, OpenKey=no_registry)
    with (
        patch.dict(sys.modules, {"winreg": registry}),
        patch.dict(os.environ, {"LOCALAPPDATA": "/dev/null"}),
        patch.object(
            ctypes,
            "windll",
            types.SimpleNamespace(
                user32=types.SimpleNamespace(GetForegroundWindow=lambda: 0)
            ),
            create=True,
        ),
    ):
        import catalog
        import pricecheck as p
        from verify_badges import verify_badges


class GrownRivenOcrTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.life = "+X to maximum Life"
        cls.es = "+X to maximum Energy Shield"
        cls.catalogue = {
            "life": {"BaseTags": ["Helm", "Gloves", "Ring"], "ExcludeTags": []},
            "riven95_life": {"Tiers": [{"Min": 112, "Max": 122}]},
            "es_local_small": {
                "BaseTags": ["EnergyShield", "Shield"],
                "ExcludeTags": ["Chest"],
            },
            "riven95_es_local_small": {"Tiers": [{"Min": 38, "Max": 40}]},
        }
        cls.bases = {
            "silk_helm_4": {"Helm", "EnergyShield", "Defences"},
            "test_chest": {"Chest", "EnergyShield", "Defences"},
        }

    def setUp(self):
        imported = patch.dict(sys.modules, {"catalog": catalog})
        imported.start()
        self.addCleanup(imported.stop)
        for table, rows in (
            (catalog.BASE_TAGS, self.bases),
            (p.AFFIX_DEFS, self.catalogue),
            (p.LABEL, {"life": self.life, "es_local_small": self.es}),
        ):
            mock = patch.dict(table, rows, clear=True)
            mock.start()
            self.addCleanup(mock.stop)
        self.bounds = p.grown_riven_bounds("silk_helm_4")

    def verify(self, first, second, third="", *, tier="0", marks=None, exact=(25,)):
        def read(path):
            txt = second if path.name == "affix-rows.png" else third
            return [{"text": txt, "x": 4, "y": 2}]

        return verify_badges(
            Image.new("RGB", (410, 120)),
            0,
            110,
            [(25, tier)] if marks is None else marks,
            [(25, first)],
            read,
            lambda text: p.detected_rolls([text], [self.life, self.es]),
            float,
            lambda _name, values, _tier: 112 <= float(values[0]) <= 122,
            grown_candidate=lambda matches: any(
                p.over_riven_bound(name, values, self.bounds)
                for name, values in matches.items()
            ),
            exact_grown=lambda text: p.exact_grown_riven_roll(text, self.bounds),
            exact_t0_marks=exact,
        )

    def test_exact_corroboration_keeps_mire_gaze_value(self):
        self.assertEqual(self.bounds, {self.life: 122, self.es: 40})
        text = "+307 to maximum Life"
        self.assertEqual(self.verify(text, text), ([text + " T0"], []))
        self.assertEqual(
            self.verify(text, "+117 to maximum Life", text), ([text + " T0"], [])
        )
        es = "+76 to maximum Energy Shield"
        self.assertEqual(self.verify(es, es), ([es + " T0"], []))

    def test_conflict_does_not_replace_grown_with_a_smaller_catalogue_roll(self):
        text = "+307 to maximum Life"
        for other in (
            "+117 to maximum Life",
            "+310 to maximum Life",
            "+3O7 to maximum Life",
        ):
            rows, warning = self.verify(text, other)
            self.assertFalse(rows)
            self.assertEqual([w["tier"] for w in warning], ["T0"])

    def test_missing_dubious_or_conflicting_t0_badge_is_not_confirmed(self):
        text = "+307 to maximum Life"
        self.assertEqual(self.verify(text, text, marks=[]), ([], []))
        for kwargs in ({"exact": ()}, {"marks": [(25, "0"), (26, "1")]}):
            rows, warnings = self.verify(text, text, **kwargs)
            self.assertFalse(rows)
            self.assertTrue(warnings)

    def test_growth_requires_eligible_base_exact_text_and_no_ocr_repair(self):
        self.assertEqual(p.grown_riven_bounds("unknown"), {})
        self.assertEqual(p.grown_riven_bounds("test_chest"), {})
        for bad in (
            "+3O7 to maximum Life",
            "+307 to maximum L ife",
            "+307 to maximum Life per enemy killed",
            "+307 to maximum Life and Mana",
            "+122 to maximum Life",
        ):
            self.assertIsNone(p.exact_grown_riven_roll(bad, self.bounds))
        text = "+99999 to maximum Life"
        self.assertFalse(self.verify(text, "", "")[0])

    def test_full_tooltip_keeps_primary_despite_truncated_red_crop(self):
        text = "+307 to maximum Life"
        lines = [
            {"x": 20, "y": 10, "text": "Rare Runed Circlet · Tier 4"},
            {"x": 21, "y": 30, "text": text},
            {"x": 260, "y": 30, "text": "T0"},
            {"x": 21, "y": 55, "text": "Forge Potential 35 / 35"},
        ]

        def read(path):
            if path.name == "affix-rows.png":
                return [{"x": 4, "y": 2, "text": "+117 to maximum Life"}]
            if path.name == "grown-affix-row.png":
                return [{"x": 4, "y": 2, "text": text}]
            self.fail(f"unexpected OCR crop: {path.name}")

        warnings = []
        with (
            patch.object(p, "riven_templates", return_value={self.life}),
            patch.object(p, "read_badges", return_value=[]),
            patch.object(p, "recognize", side_effect=read),
            patch.object(
                p, "compact_riven_lines", return_value=["+07 to maximum Life T0"]
            ),
        ):
            explicit, _ = p.item_lines(
                lines,
                0,
                Image.new("RGB", (410, 120)),
                base="silk_helm_4",
                warnings=warnings,
            )
        self.assertEqual(p.detected_rolls(explicit, [self.life]), {self.life: ["307"]})
        self.assertFalse(warnings)
        self.assertFalse(
            any("07 to maximum Life" in row and "307" not in row for row in explicit)
        )

    def test_normal_tier_evidence_keeps_original_verification(self):
        first = "+116 to maximum Life"
        second = "+118 to maximum Life"
        self.assertEqual(self.verify(first, first, tier="1"), ([], []))
        self.assertTrue(self.verify(first, second, tier="1")[1])


if __name__ == "__main__":
    unittest.main()
