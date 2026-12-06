import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

from game_market_form import fill_reviewed_form, market_fields


def row(text, x, y):
    return {"text": text, "x": x, "y": y}


# Anchors observed on the current Patch 102 Buy panel at the reference scale.
BUY = [
    row("SETTLER WAGON", [16, 119], [56, 56]),
    row("MARKET", 297, 98),
    row("BUY", 65, 165),
    row("SELL", 157, 165),
    row("Name or base", [52, 98, 117], [229, 232, 227]),
    row("Any rarity", [51, 84], [268, 267]),
    row("Level of all Skill Gems", 51, 384),
    row("Max level", 52, 422),
    row("Min gold", 175, 421),
    row("Clear", 434, 422),
    row("Search", 501, 422),
    row("Save search", [50, 87], [461, 459]),
]


MODS_PLACEHOLDER = "Mods, e.g. Life 60+, Sockets 4+"
# Windows OCR of the user's Patch 103 screenshot, while base suggestions are
# visible. The menu inserts a 39 px row above rarity but below the Name input.
AFTER_BASE = [
    row("SETTLER WAGON", [56, 159], [104, 104]),
    row("MARKET", 263, 146),
    row("BUY", 105, 213),
    row("Oathkeeper Plate", [91, 179], [275, 275]),
    row("Core Touched Oathkeeper Plate", 459, 316),
    row("Any rarity", [91, 124], [355, 354]),
    row(MODS_PLACEHOLDER, 92, 472),
    row("Max level", 92, 509),
    row("Min gold", 216, 508),
    row("Clear", 466, 507),
    row("Seorch", 540, 508),
    row("Save search", 91, 548),
]


def patched_buy(*, name="", mods="", dropdown=False):
    lines = []
    for r in AFTER_BASE:
        text, x, y = (r[key] for key in ("text", "x", "y"))
        first_y = y[0] if isinstance(y, list) else y
        if not dropdown and text == "Core Touched Oathkeeper Plate":
            continue
        if not dropdown and first_y >= 355:
            y = [v - 39 for v in y] if isinstance(y, list) else y - 39
        lines.append(
            row(
                (name or "Name or base")
                if text == "Oathkeeper Plate"
                else (mods or MODS_PLACEHOLDER)
                if text == MODS_PLACEHOLDER
                else text,
                x,
                y,
            )
        )
    return lines


class NativeMarketTests(unittest.TestCase):
    def test_only_anchored_buy_controls_and_scale(self):
        for factor in (0.75, 1, 1.5):

            def scale(value, factor=factor):
                return (
                    [int(x * factor) for x in value]
                    if isinstance(value, list)
                    else int(value * factor)
                )

            lines = [row(r["text"], scale(r["x"]), scale(r["y"])) for r in BUY]
            self.assertEqual(
                set(market_fields(lines)), {"name", "mods", "clear", "search"}
            )
        for anchor in (
            "BUY",
            "MARKET",
            "Any rarity",
            "Max level",
            "Min gold",
            "Save search",
        ):
            self.assertFalse(market_fields([r for r in BUY if r["text"] != anchor]))

    def test_observed_search_misread_is_bound_to_clear_and_the_buy_row(self):
        lines = [row("Seorch", 501, 422) if r["text"] == "Search" else r for r in BUY]
        self.assertIn("search", market_fields(lines))
        moved = [row("Seorch", 501, 388) if r["text"] == "Seorch" else r for r in lines]
        self.assertNotIn("search", market_fields(moved))
        self.assertNotIn(
            "search", market_fields([r for r in lines if r["text"] != "Clear"])
        )

    def test_covered_search_stays_manual(self):
        covered = [r for r in BUY if r["text"] not in {"Clear", "Search"}]
        self.assertEqual(set(market_fields(covered)), {"name", "mods"})

    def test_wrong_form_or_unreadable_field_receives_no_input(self):
        for fields in ({}, {"name": ("Name or base", 52, 229)}):

            def act(_):
                self.fail("unverified form must not receive input")

            self.assertEqual(
                fill_reviewed_form(
                    [("mods", "Life 60+")], lambda fields=fields: fields, act, act
                ),
                (False, False),
            )

    def test_fills_and_submits_only_if_same_control_confirms_text(self):
        fields = market_fields(BUY)
        clicks = []
        values = []

        def click(control):
            clicks.append(control[0])
            return True

        def replace(value):
            values.append(value)
            fields["mods"] = (value, 51, 384)
            return True

        text = "Level of all Skill Gems, Life 60+"
        self.assertEqual(
            fill_reviewed_form([("mods", text)], lambda: fields, click, replace),
            (True, True),
        )
        self.assertEqual(values, [text])
        self.assertEqual(clicks, ["Level of all Skill Gems", "Search"])

    def test_empty_name_replaces_stale_name_without_clearing_form(self):
        fields = market_fields(BUY)
        fields["name"] = ("Old item", 52, 229)
        clicks = []
        values = []

        def click(control):
            clicks.append(control[0])
            return True

        def replace(value):
            values.append(value)
            fields["name"] = ("Name or base", 52, 229)
            return True

        result = fill_reviewed_form(
            [("name", ""), ("mods", "Level of all Skill Gems")],
            lambda: fields,
            click,
            replace,
        )
        self.assertEqual(result, (True, True))
        self.assertEqual(values, [""])
        self.assertEqual(clicks, ["Old item", "Search"])

    def test_tier_glyph_ocr_alias_requires_confirmed_input(self):
        fields = market_fields(BUY)
        fields["mods"] = ("Life 60+, Fire Resistance Tl", 51, 384)
        typed = []
        clicks = []
        result = fill_reviewed_form(
            [("mods", "Life 60+, Fire Resistance T1")],
            lambda: fields,
            lambda value: (clicks.append(value[0]), True)[1],
            lambda value: (typed.append(value), True)[1],
        )
        self.assertEqual(result, (True, True))
        self.assertEqual(typed, ["Life 60+, Fire Resistance T1"])
        self.assertEqual(clicks[-1], "Search")
        fields["mods"] = ("Life 50+, Fire Resistance Tl", 51, 384)
        self.assertEqual(
            fill_reviewed_form(
                [("mods", "Life 60+, Fire Resistance T1")],
                lambda: fields,
                lambda _: True,
                lambda _: True,
            ),
            (False, False),
        )

    def test_focus_loss_or_autocomplete_never_submits(self):
        clicks = []
        fields = market_fields(BUY)

        def click(control):
            clicks.append(control[0])
            return True

        def lose_focus(_):
            fields.clear()
            return False

        self.assertEqual(
            fill_reviewed_form(
                [("mods", "Life 60+")], lambda: fields, click, lose_focus
            ),
            (False, False),
        )
        fields = market_fields(BUY)
        # A suggestion cannot confirm the editable row's value.
        self.assertEqual(
            fill_reviewed_form(
                [("mods", "Life 60+")], lambda: fields, click, lambda _: True
            ),
            (False, False),
        )
        self.assertNotIn("Search", clicks)

    def test_reported_open_autocomplete_still_recognizes_exact_name_and_mods(self):
        fields = market_fields(AFTER_BASE)
        self.assertEqual(fields["name"], ("Oathkeeper Plate", 91, 275))
        self.assertEqual(fields["mods"], (MODS_PLACEHOLDER, 92, 472))
        self.assertEqual(fields["clear"], ("Clear", 466, 507))
        self.assertEqual(fields["search"], ("Search", 540, 508))

    def test_reset_refocus_fill_and_click_once_with_base_suggestions_open(self):
        for mods in (
            "Life 60+",
            "Fire Resistance T1",
            "Level of all Skill Gems, Life 60+, Fire Resistance T1",
        ):
            with self.subTest(mods=mods):
                self._assert_form_roundtrip(mods)
        self._assert_form_roundtrip("Life 60+", submit=False)
        self._assert_form_roundtrip("Life 60+", lost_mods=True)

    def _assert_form_roundtrip(self, mods, *, submit=True, lost_mods=False):
        name = "Oathkeeper Plate"
        state = {"name": name, "mods": "Life 80+", "dropdown": True}
        clicks = []
        typed = []

        def click(field):
            clicks.append(field)
            if field[0] == "Clear":
                state.update(name="", mods="", dropdown=False)
            return True

        def replace(text):
            typed.append(text)
            if clicks[-1][0] == MODS_PLACEHOLDER:
                state["mods"] = text.replace("T1", "Tl")
            elif clicks[-1][0] == "Name or base":
                state.update(name=text, dropdown=True)
                if lost_mods:
                    state["mods"] = "Life 50+"
            else:
                self.fail("Only verified text fields receive input")
            return True

        result = fill_reviewed_form(
            [("mods", mods), ("name", name)],
            lambda: market_fields(patched_buy(**state)),
            click,
            replace,
            submit=submit,
            reset=True,
        )
        expected_clicks = [
            ("Clear", 466, 507),
            (MODS_PLACEHOLDER, 92, 433),
            ("Name or base", 91, 275),
        ]
        if submit and not lost_mods:
            expected_clicks.append(("Search", 540, 508))
        self.assertEqual(result, (not lost_mods, submit and not lost_mods))
        self.assertEqual(typed, [mods, name])
        self.assertEqual(clicks, expected_clicks)

    def test_clear_requires_unique_verified_row_and_empty_readback(self):
        for rows in (
            [r for r in AFTER_BASE if r["text"] != "Clear"],
            [*AFTER_BASE, row("Clear", 480, 507)],
            [r for r in AFTER_BASE if r["text"] != "Seorch"],
        ):

            def forbidden(_):
                self.fail("Ambiguous Clear must not receive input")

            self.assertEqual(
                fill_reviewed_form(
                    [("mods", "Life 60+"), ("name", "Oathkeeper Plate")],
                    lambda rows=rows: market_fields(rows),
                    forbidden,
                    forbidden,
                    reset=True,
                ),
                (False, False),
            )
        clicked = []
        self.assertEqual(
            fill_reviewed_form(
                [("mods", "Life 60+"), ("name", "Oathkeeper Plate")],
                lambda: market_fields(AFTER_BASE),
                lambda field: (clicked.append(field[0]), True)[1],
                forbidden,
                reset=True,
            ),
            (False, False),
        )
        self.assertEqual(clicked, ["Clear"])

    def test_fill_only_never_submits_broader_search(self):
        fields = market_fields(BUY)
        clicks = []
        text = "Life 60+"

        def replace(value):
            fields["mods"] = (value, 51, 384)
            return True

        self.assertEqual(
            fill_reviewed_form(
                [("mods", text)],
                lambda: fields,
                lambda field: (clicks.append(field[0]), True)[1],
                replace,
                submit=False,
            ),
            (True, False),
        )
        self.assertEqual(fields["mods"][0], text)
        self.assertNotIn("Search", clicks)


if __name__ == "__main__":
    unittest.main()
