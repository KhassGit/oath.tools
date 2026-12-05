import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scanner"))

from riven_growth import growth_factor, growth_source


class RivenGrowthTests(unittest.TestCase):
    def test_only_observed_defensive_ids_with_real_factor(self):
        for affix in ("life", "riven95_fire_res", "riven95_skill_level", ""):
            with self.subTest(affix=affix):
                self.assertIsNone(growth_source(affix, 2))
        for factor in (None, False, True, 0, 1, -3, float("nan"), float("inf"), "2"):
            with self.subTest(factor=factor):
                self.assertIsNone(growth_factor("riven95_life", factor))

    def test_base_roll_is_not_an_input_to_the_source_estimate(self):
        self.assertEqual(
            growth_source("riven95_life", 2.5199999809265137),
            {"factor": 2.5199999809265137, "estimatedRt": 76},
        )
        self.assertEqual(
            growth_source("riven95_es_local_small", 1.7000000476837158),
            {"factor": 1.7000000476837158, "estimatedRt": 35},
        )

    def test_off_grid_factor_is_shown_without_a_guessed_rt(self):
        self.assertEqual(growth_source("riven95_life", 1.415), {"factor": 1.415})


if __name__ == "__main__":
    unittest.main()
