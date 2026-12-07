"""Replay game clipboard captures with the shipped catalog, including in CI."""

import json
import sys
import unittest
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scanner"))
from clipboard_item import parse_item

data = json.loads((root / "desktop/guides/cubeItems.json").read_text(encoding="utf-8"))
bases = {v["id"]: v["name"] for v in data["bases"]}
slots = {v["id"]: [v["slot"]] for v in data["bases"]}
implicit_lines = {v["id"]: v.get("implicit", []) for v in data["bases"]}
uniques = {
    v["id"]: (v["name"], v["base"], [line["label"] for line in v["lines"]])
    for v in data["uniques"]
}

flavours = {v["id"]: v.get("flavour", "") for v in data["uniques"]}


def fixture(name):
    return (root / "scripts" / "fixtures" / (name + ".txt")).read_text(encoding="utf-8")


class GameExports(unittest.TestCase):
    def test_game_exports(self):
        for file, base, uid, explicit, implicit in (
            ("frostgrave-maul", "ash_greatmace_7", "u200_frostgrave_maul", 5, 2),
            ("hollow-saint", "ritual_chest_7", "u200_hollow_saint_garb", 4, 1),
            ("last-legion", "chain_belt", "standard_of_the_last_legion", 7, 1),
            ("doom-shroud", "chain_chest_7", "", 6, 1),
            ("chisel-idol", "idol_chisel", "", 2, 0),
            ("graniteoath-dwarven-rune", "dwarven_rune", "", 4, 1),
        ):
            with self.subTest(file=file):
                sample = (
                    Path(__file__).parent / "fixtures" / (file + ".txt")
                ).read_text(encoding="utf-8")
                result = parse_item(sample, bases, uniques, implicit_lines, slots)
                self.assertEqual(result[:2], (base, uid))
                self.assertEqual((len(result[4]), len(result[5])), (explicit, implicit))

    def test_detailed_unique_requirements_preserve_rolls_and_item_level(self):
        sample = fixture("breastplate-of-the-long-verdict")
        for text, safe in (
            (sample, True),
            (sample.replace("Requires Level 76, Str 122\n", ""), True),
            (sample.rsplit("--------", 1)[0], True),
            (sample.replace("Str 122", "Dex 122, Int 50"), True),
            (sample.replace("Red Tier IV", "Red Tier IV\nUnknown modifier"), False),
            (sample.replace("Signature\n", "Signature\nItem Level: 80\n"), False),
            (sample + "\n" + sample, False),
        ):
            with self.subTest(safe=safe, text=text):
                diagnostic = {}
                result = parse_item(
                    text,
                    bases,
                    uniques,
                    implicit_lines,
                    slots,
                    flavours=flavours,
                    diagnostics=diagnostic,
                )
                self.assertEqual(
                    result[:3],
                    ("plate_chest_6", "breastplate_of_the_long_verdict", "Unique"),
                )
                self.assertEqual(diagnostic.get("identity_only", False), not safe)
                if safe:
                    self.assertEqual(result[-1], 84)
                    self.assertEqual(result[5], ["Regenerate 10 Life per second"])
                    self.assertEqual(len(result[4]), 5)
                    self.assertTrue(result[4][0].endswith("[100 to 0.2]"))
                    self.assertEqual(result[4][1], "+169 to maximum Life   [140-170]")
                else:
                    self.assertEqual(result[4:6], ([], []))

    def test_core_touched_magic_ring_report(self):
        sample = (
            Path(__file__).parent / "fixtures" / "core-prismatic-ring.txt"
        ).read_text(encoding="utf-8")
        result = parse_item(sample, bases, uniques, implicit_lines, slots)
        self.assertEqual(result[:3], ("ct_poison_prismatic_ring", "", "Magic"))
        self.assertEqual(result[4], ["+41 to Strength"])
        self.assertEqual(
            result[5],
            [
                "+9% to all Elemental Resistances",
                "+1 to Level of all Poison Skill Gems",
            ],
        )
        self.assertIsNone(
            parse_item(
                sample,
                {"prismatic_ring": bases["prismatic_ring"]},
                uniques,
                implicit_lines,
                slots,
            )
        )
        self.assertIsNone(
            parse_item(
                sample.replace("  Ring", "  Belt"),
                bases,
                uniques,
                implicit_lines,
                slots,
            )
        )

    def test_shipped_base_headers_and_magic_name_forms(self):
        for row in data["bases"]:
            key, name, slot = row["id"], row["name"], row["slot"]
            if not slot or key.startswith(("rune_", "matpack_")):
                continue
            slot = "Dwarven Rune" if slot == "DwarvenRune" else slot
            for sample in (
                f"Fixture\n{name}  ·  Magic {slot}",
                f"Fixture\n{name}\nRarity: Magic · {slot}",
                f"Fixtureprefix {name}\nRarity: Magic · {slot}",
                f"{name} of the Fixturesuffix\nRarity: Magic · {slot}",
                f"Fixtureprefix  {name} of the Fixturesuffix\r\nRarity: Magic  ·  {slot}",
            ):
                with self.subTest(base=key, sample=sample):
                    result = parse_item(sample, bases, uniques, implicit_lines, slots)
                    self.assertIsNotNone(result)
                    self.assertEqual(result[:3], (key, "", "Magic"))

    def test_magic_chest_captured_title_grade_and_sections(self):
        sample = fixture("sellswords-coat-of-the-adder")
        result = parse_item(sample, bases, uniques, implicit_lines, slots)
        self.assertEqual(result[:3], ("brigandine_chest_9", "", "Magic"))
        self.assertEqual(
            result[4:6],
            (["+34% to Poison Resistance"], ["Gain 3 Life per enemy killed"]),
        )

    def test_emberforged_and_plain_unique_use_same_catalog_id_but_no_patch_metadata(
        self,
    ):
        forged = fixture("emberforged-deepwarden-lantern")
        plain = forged.removeprefix("Emberforged ").replace(
            "Emberforged: raised to the Core's measure\n", ""
        )
        for sample in (forged, plain):
            with self.subTest(forged=sample == forged):
                result = parse_item(
                    sample, bases, uniques, implicit_lines, slots, flavours=flavours
                )
                self.assertEqual(
                    result[:3], ("onyx_amulet", "deepwarden_lantern", "Unique")
                )
                self.assertEqual(result[3], sample.splitlines()[0])
                self.assertEqual(result[5], ["+12 to all Attributes"])
                self.assertEqual(len(result[4]), 4)
                self.assertTrue(result[4][-1].startswith("Enemies you kill"))

    def test_known_items_keep_identity_when_future_sections_are_added(self):
        for file, identity in (
            ("core-prismatic-ring", ("ct_poison_prismatic_ring", "", "Magic")),
            ("sellswords-coat-of-the-adder", ("brigandine_chest_9", "", "Magic")),
            (
                "emberforged-deepwarden-lantern",
                ("onyx_amulet", "deepwarden_lantern", "Unique"),
            ),
        ):
            with self.subTest(file=file):
                sample = fixture(file)
                first, tail = sample.split("\n", 1)
                changed = first + "\nFormat revision: 104.2\nDisplay schema: 3\n" + tail
                changed += "\n--------\nUnexpected game section\n--------\nAnother future block\n"
                notes = {}
                result = parse_item(
                    changed,
                    bases,
                    uniques,
                    implicit_lines,
                    slots,
                    flavours=flavours,
                    diagnostics=notes,
                )
                self.assertEqual(result[:3], identity)
                self.assertEqual(result[4:6], ([], []))
                self.assertEqual(notes, {"identity_only": True})

    def test_extra_help_does_not_replace_chisel_idol_mods(self):
        sample = fixture("chisel-idol")
        known = parse_item(sample, bases, uniques, implicit_lines, slots)[4]
        for extra in (
            "Right-click: use it near a Shrine at Level 90.",
            "A new category of help.\n+50 to Dexterity",
            "A note with the text 9% increased cast speed.",
        ):
            with self.subTest(extra=extra):
                notes = {}
                result = parse_item(
                    sample.rstrip() + "\n--------\n" + extra,
                    bases,
                    uniques,
                    implicit_lines,
                    slots,
                    diagnostics=notes,
                    matches_affix=lambda _, line: line in known,
                )
                self.assertEqual(result[4:6], (known, []))
                self.assertTrue(notes["identity_only"])

    def test_recovery_keeps_recognized_prefix_and_never_uses_later_blocks(self):
        sample = fixture("graniteoath-dwarven-rune")
        known = parse_item(sample, bases, uniques, implicit_lines, slots)[4]
        text = sample.replace("Right-click: set it", "Experimental: set it")
        text += "\n--------\n" + known[0]
        notes = {}
        result = parse_item(
            text,
            bases,
            uniques,
            implicit_lines,
            slots,
            diagnostics=notes,
            matches_affix=lambda _, line: line in known,
        )
        self.assertEqual(result[4], known)
        self.assertEqual(result[5], ["+12 to maximum Life"])
        self.assertTrue(notes["identity_only"])

    def test_equipment_comparison_does_not_replace_rare_helmet_mods(self):
        # Synthetic reconstruction of the reported layout, not a raw game export.
        text = fixture("archon-crown-comparison-replay")
        known_implicit = "20% increased Mana Regeneration Rate"
        explicit = [
            "+94 to maximum Life",
            "72% increased Energy Shield",
            "+73 to maximum Mana",
            "+52 to Intelligence",
            "5% of Physical Damage taken as Fire, Cold and Lightning, split evenly",
            "Regenerate 14 Life per second",
        ]
        for sample in (text, text.split("--------\nRight Click", 1)[0]):
            notes = {}
            result = parse_item(
                sample,
                bases,
                uniques,
                implicit_lines,
                slots,
                diagnostics=notes,
                matches_affix=lambda _, line: line in [known_implicit, *explicit],
            )
            self.assertEqual(result[:3], ("silk_helm_6", "", "Rare"))
            self.assertEqual(result[4:6], (explicit, [known_implicit]))
            self.assertFalse(notes.get("identity_only", False))

        # A purported comparison containing an actual modifier is not trusted.
        notes = {}
        altered = text.replace("↑ 342 Energy Shield", "+94 to maximum Life")
        result = parse_item(
            altered,
            bases,
            uniques,
            implicit_lines,
            slots,
            diagnostics=notes,
            matches_affix=lambda _, line: line in [known_implicit, *explicit],
        )
        self.assertTrue(notes["identity_only"])
        self.assertEqual(result[4:6], ([known_implicit], []))

    def test_old_names_require_the_same_stable_id_and_do_not_switch_variants(self):
        sample = fixture("core-prismatic-ring")
        old, current = "Core Touched Prismatic Ring", "Core Touched Irradiant Ring"
        renamed = {**bases, "ct_poison_prismatic_ring": current}
        aliases = {"ct_poison_prismatic_ring": {old}}
        result = parse_item(
            sample, renamed, uniques, implicit_lines, slots, base_aliases=aliases
        )
        self.assertEqual(result[:3], ("ct_poison_prismatic_ring", "", "Magic"))
        variant_id = "fixture_same_name"
        self.assertIsNone(
            parse_item(
                sample,
                {**renamed, variant_id: old},
                uniques,
                implicit_lines,
                {**slots, variant_id: ["Ring"]},
                base_aliases=aliases,
            )
        )
        self.assertIsNone(
            parse_item(
                sample.replace("Core Touched", "Gnome Made", 1),
                bases,
                uniques,
                implicit_lines,
                slots,
            )
        )

    def test_old_unique_name_and_old_base_remain_an_exact_pair(self):
        sample = fixture("emberforged-deepwarden-lantern")
        uid = "deepwarden_lantern"
        name, _, lines = uniques[uid]
        current = {**uniques, uid: ("Deepwarden's New Lamp", "prismatic_ring", lines)}
        notes = {}
        result = parse_item(
            sample,
            bases,
            current,
            implicit_lines,
            slots,
            unique_aliases={uid: {(name, "onyx_amulet")}},
            flavours=flavours,
            diagnostics=notes,
        )
        self.assertEqual(result[:3], ("onyx_amulet", uid, "Unique"))
        self.assertEqual(notes["legacy_base"], "onyx_amulet")

    def test_ambiguous_named_bases_are_not_guessed(self):
        self.assertIsNone(
            parse_item(
                "Prismatic Ring and Cogwheel Ring\nRarity: Magic \u00b7 Ring",
                bases,
                uniques,
                implicit_lines,
                slots,
            )
        )

    def test_quiet_ward_display_range(self):
        item = next(u for u in data["uniques"] if u["id"] == "crown_of_the_quiet_ward")
        (line,) = [mod for mod in item["lines"] if mod["key"][0] == "EnergyShieldMore"]
        self.assertEqual((line["lo"], line["hi"]), (0.4, 0.5))

    def test_magic_idol_names(self):
        for key, name in bases.items():
            if key.startswith("idol_"):
                with self.subTest(base=key):
                    result = parse_item(
                        f"Thunder-veined {name} of Chant\nRarity: Magic · Idol 1x2",
                        bases,
                        uniques,
                        implicit_lines,
                        slots,
                    )
                    self.assertEqual(result[0], key)


if __name__ == "__main__":
    unittest.main()
