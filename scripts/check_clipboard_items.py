"""Exercise the actual item catalog with generated exports and captured game exports."""

import json
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))
import pricecheck as p
from catalog import BASE_FILTERS, BASE_IMPLICITS, BASE_TYPES, item_dir
from clipboard_item import parse_item, roll_bonus


def parse(text):
    return parse_item(
        text,
        p.BASE,
        p.UNIQUE,
        BASE_IMPLICITS,
        BASE_FILTERS,
        p.PRIMAL_UNIQUES,
        base_types=BASE_TYPES,
    )


class ClipboardItems(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        items = item_dir()
        cls.patch = (
            json.loads((items.parent / "Gameplay/changed_patch.json").read_bytes())[
                "patch"
            ]
            if items
            else 0
        )

    def test_flawless_header_and_oathsworn_tiers(self):
        from unittest.mock import patch

        import service

        grade = "FLAWLESS RARE · its rolled lines count 22% more"
        gloves = f"Vow Clutch\nCore Touched Astral Gloves\n{grade}\nRarity: Rare · Gloves\n--------\n156% increased Energy Shield"
        self.assertEqual(parse(gloves)[0], "ct_malice_silk_gloves_7")
        boots = f"Blood Tread\nAstral Slippers · Rare Boots\n{grade}\n--------\n+18 to Intelligence\n--------\n120% increased Energy Shield (Oathsworn)\n+55 to Dexterity"
        with patch.object(service, "emit") as send:
            service.item(*parse(boots), roll_bonus=roll_bonus(boots))
        tiers = send.call_args.kwargs["tiers"]
        # These historical captures exceed the installed 102 and 104 roll bounds.
        # Their visible values must survive without an invented tier.
        if self.patch in {102, 104}:
            self.assertEqual(
                send.call_args.kwargs["rolls"]["X% increased Energy Shield"], ["120"]
            )
            self.assertNotIn("X% increased Energy Shield", tiers)
            with patch.object(service, "emit") as current:
                service.item(*parse(boots.replace("120%", "118%")), roll_bonus=22)
            self.assertEqual(
                current.call_args.kwargs["tiers"]["X% increased Energy Shield"][0],
                "≈T0",
            )
        else:
            self.assertEqual(tiers["X% increased Energy Shield"][0], "≈T0")
        self.assertEqual(tiers["+X to Dexterity"][0], "≈T1")

    def test_all_catalog_bases(self):
        self.assertGreater(len(p.BASE), 600)
        for key, name in p.BASE.items():
            with self.subTest(key=key):
                slot = BASE_FILTERS.get(key, [""])[0]
                self.assertEqual(
                    parse(f"Test\n{name} · Rare {slot}\n--------\n+5 to Strength")[0],
                    key,
                )

    def test_unique_catalog(self):
        for uid, (name, base, *_) in p.UNIQUE.items():
            with self.subTest(uid=uid):
                if base not in p.BASE:
                    continue
                text = f"{name}\n{p.BASE[base]} · Unique"
                result = parse(text)
                matches = [k for k, v in p.UNIQUE.items() if v[:2] == [name, base]]
                if len(matches) > 1:
                    self.assertIsNone(result)
                else:
                    self.assertEqual(result[:2], (base, uid))

    def test_catalog_variant_signatures(self):
        for uid, (name, base, mods) in p.UNIQUE.items():
            with self.subTest(uid=uid):
                state = "Primal" if uid in p.PRIMAL_UNIQUES else "Non-Primal"
                text = (
                    f"{name}\n{p.BASE[base]} · Unique · {state}\n--------\n"
                    + "\n".join(mods)
                )
                self.assertEqual(parse(text)[:2], (base, uid))

    def test_great_rare_mire_whisper(self):
        from unittest.mock import patch

        import service

        text = """Mire Whisper
Agate Amulet · Rare
GREAT RARE · its rolled lines count 8% more
--------
+18 to Strength
+18 to Intelligence
--------
Adds 5 to 69 Lightning Damage to Attacks
+2 to Level of all Skill Gems
53% increased Fire Damage · adds
69% increased Mana Regeneration Rate
Your Minions have 60% increased damage on Critical Strikes
+57% to Poison Resistance
--------
Forge Potential 41 / 41"""
        with (
            patch.object(service, "emit") as emit,
            patch.object(service, "market", (None, [])),
        ):
            service.item(*parse(text), roll_bonus=8)
        item = emit.call_args.kwargs
        self.assertEqual(len(item["rolls"]), 6)
        for label, tier in [
            ("X% increased Fire Damage", "≈T3"),
            ("X% increased Mana Regeneration Rate", "≈T1"),
        ]:
            self.assertEqual(item["tiers"][label][0], tier)
        poison = "+X% to Poison Resistance"
        minion = "Your Minions have +X% to Critical Strike Multiplier"
        if self.patch in {102, 104}:
            self.assertEqual(item["rolls"][poison], ["57"])
            self.assertNotIn(poison, item["tiers"])
            self.assertNotIn(minion, item["tiers"])
            with patch.object(service, "emit") as current:
                service.item(*parse(text.replace("57%", "53%")), roll_bonus=8)
            self.assertEqual(current.call_args.kwargs["tiers"][poison][0], "≈T0")
        else:
            self.assertEqual(item["tiers"][poison][0], "≈T0")
            self.assertEqual(item["tiers"][minion][0], "≈T3")
        self.assertEqual(
            item["rolls"]["Your Minions have +X% to Critical Strike Multiplier"], ["24"]
        )
        self.assertNotIn("X% increased Damage", item["rolls"])

    def test_doom_shroud(self):
        result = parse(
            (Path(__file__).parent / "fixtures" / "doom-shroud.txt").read_text(
                encoding="utf-8"
            )
        )
        self.assertEqual(result[:4], ("chain_chest_7", "", "Rare", "Doom Shroud"))
        self.assertEqual(len(result[4]), 6)
        self.assertEqual(result[5], ["+8% to all Elemental Resistances"])
        self.assertIn("+96 to maximum Energy Shield (this item only)", result[4])
        self.assertIsNone(result[7])

    def test_special_base_pricecheck_entry_point(self):
        from unittest.mock import patch

        import service

        sample = (
            Path(__file__).parent / "fixtures" / "core-prismatic-ring.txt"
        ).read_text(encoding="utf-8")
        expected = "ct_poison_prismatic_ring"
        rows = [
            [base, "", "Magic", {}, {"gloomsilver": 1}, "", 70, 1, None]
            for base in ("prismatic_ring", expected)
        ]
        with (
            patch.object(p, "foreground_game", return_value=True),
            patch("clipboard_item.fresh_text", return_value=sample),
            patch.object(service, "market", (None, rows)),
            patch.object(service, "emit") as send,
        ):
            service.capture()
        self.assertEqual(send.call_args.args, ("item",))
        item = send.call_args.kwargs
        self.assertEqual(item["base"], expected)
        self.assertEqual([row[0] for row in item["rows"]], [expected])
        self.assertEqual(item["rolls"]["+X to Strength"], ["41"])
        self.assertEqual(len(item["implicit"]), 2)

    def test_sellswords_coat_real_magic_export(self):
        from unittest.mock import patch

        import service

        sample = (
            Path(__file__).parent / "fixtures" / "sellswords-coat-of-the-adder.txt"
        ).read_text(encoding="utf-8")
        base = "brigandine_chest_9"
        rows = [
            [key, "", "Magic", {}, {"gloomsilver": 1}, "", 70, 1, None]
            for key in ("brigandine_chest_8", base)
        ]
        with (
            patch.object(p, "foreground_game", return_value=True),
            patch("clipboard_item.fresh_text", return_value=sample),
            patch.object(service, "market", (None, rows)),
            patch.object(service, "emit") as send,
        ):
            service.capture()
        self.assertEqual(send.call_args.args, ("item",))
        item = send.call_args.kwargs
        self.assertEqual(
            (item["base"], item["rarity"], item["baseGrade"]), (base, "Magic", 63)
        )
        self.assertEqual([row[0] for row in item["rows"]], [base])
        self.assertEqual(item["implicit"], ["Gain 3 Life per enemy killed"])
        self.assertEqual(item["rolls"], {"+X% to Poison Resistance": ["34"]})

    def test_decorated_bases_with_game_type_names(self):
        # Generated labels are deliberately not item names themselves. "Runed"
        # would collide with real bases such as Runed Hatchet and Runed Kris.
        for key, name in p.BASE.items():
            slot = BASE_FILTERS.get(key, [""])[0]
            if not slot or key.startswith(("rune_", "matpack_")):
                continue
            category = BASE_TYPES.get(key, "")
            if category == "DwarvenRune":
                category = "Dwarven Rune"
            for item_type in sorted({slot, category} - {""}):
                for title in (
                    f"Testprefixed {name}",
                    f"{name} of the Testsuffix",
                    f"Testprefixed  {name}  of the Testsuffix",
                ):
                    with self.subTest(key=key, item_type=item_type, title=title):
                        result = parse(f"{title}\nRarity: Magic  ·  {item_type}")
                        self.assertEqual(result[:3], (key, "", "Magic"))

    def test_overlapping_bases_never_silently_change_identity(self):
        for title, slot, expected in [
            ("Hatchet of the Adder", "One-Handed Axe", "axe1h_1"),
            ("Runed Hatchet of the Adder", "One-Handed Axe", "axe1h_5"),
            ("Kris of the Adder", "Dagger", "dagger_5"),
            ("Runed Kris of the Adder", "Rune Dagger", "rune_dagger_1"),
            ("Runed Kris of the Adder", "MainHand", "rune_dagger_1"),
            ("Runed Kris of the Adder", "Dagger", None),
            ("Sellsword's Coat of the Adder", "Helm", None),
            ("Ashen Sellsword's Coat of the Adder", "Chest", None),
        ]:
            with self.subTest(title=title, slot=slot):
                result = parse(f"{title}\nRarity: Magic · {slot}")
                self.assertEqual(result[0] if result else None, expected)

    def test_pricecheck_entry_point(self):
        from unittest.mock import patch

        import service

        sample = (Path(__file__).parent / "fixtures" / "doom-shroud.txt").read_text(
            encoding="utf-8"
        )
        with (
            patch.object(p, "foreground_game", return_value=True),
            patch(
                "clipboard_item.fresh_text",
                side_effect=[sample, None, "unrelated text"],
            ),
            patch.object(
                service, "report_tooltip_image", return_value=None
            ) as capture_image,
            patch.object(service, "emit") as send,
        ):
            service.capture()
            event = send.call_args.kwargs
            self.assertEqual(event["source"], "clipboard")
            self.assertEqual(event["rolls"]["X × Othala"], [2])
            self.assertEqual(len(event["rolls"]), 7)
            self.assertEqual(event["origins"]["+X to Intelligence"], "Crafted")
            self.assertNotIn("es_global", event["mods"]["+X to maximum Energy Shield"])
            capture_image.assert_not_called()
            for _ in range(2):
                service.capture()
                self.assertEqual(send.call_args.args, ("unreadable",))
            self.assertEqual(capture_image.call_count, 2)

    def test_separate_rarity_line_for_every_base(self):
        for key, name in p.BASE.items():
            slot = BASE_FILTERS.get(key, [""])[0]
            with self.subTest(key=key):
                self.assertEqual(
                    parse(f"Test\n{name}\nRarity: Rare · {slot or 'Gear'}")[0], key
                )

    def test_unique_mod_values(self):
        import json

        from catalog import display_number, item_dir, render_mod, search_template

        records = json.loads((item_dir() / "uniques.json").read_bytes())["uniques"]
        for record in records:
            uid = record["Id"].lower()
            for data, mod in zip(record["Mods"], p.UNIQUE[uid][2], strict=True):
                axes = re.findall(r"\b[XY]\b", mod)
                if not axes:
                    continue
                for edge in ("Min", "Max"):
                    with self.subTest(uid=uid, mod=mod, edge=edge):
                        x, y = data.get(edge, 0), data.get(edge + "2", 0)
                        name = search_template(mod)
                        text = render_mod(mod, x, y)
                        rolls = p.detected_rolls([text], [name], ocr=False)
                        self.assertEqual(
                            rolls.get(name),
                            [display_number(x if axis == "X" else y) for axis in axes],
                        )

    def test_vowbound_search_values(self):
        from unittest.mock import patch

        import service

        text = (Path(__file__).parent / "fixtures/last-legion.txt").read_text(
            encoding="utf-8"
        )
        with patch.object(service, "emit") as send:
            service.item(*parse(text))
        event = send.call_args.kwargs
        self.assertEqual(event["rolls"]["X% increased Movement Speed"], ["-6"])
        self.assertEqual(event["origins"]["+X to maximum Energy Shield"], "Vow 1")
        self.assertEqual(event["rolls"]["+X to maximum Energy Shield"], ["49"])
        self.assertEqual(event["origins"]["+X to Intelligence"], "Vow 2")

    def test_socket_effects_are_separate_from_native_affixes(self):
        from unittest.mock import patch

        import service

        text = (Path(__file__).parent / "fixtures/sorrow-bite.txt").read_text(
            encoding="utf-8"
        )
        with patch.object(service, "emit") as send:
            service.item(*parse(text), socket_info=service.clipboard_sockets(text))
        event = send.call_args.kwargs
        self.assertEqual(event["socketInfo"]["count"], 2)
        self.assertEqual(
            event["socketInfo"]["effects"]["othala"],
            ["+0.5 to Level of all Skill Gems"] * 2,
        )
        self.assertEqual(event["rolls"]["+X to Level of all Skill Gems"], ["2"])
        self.assertEqual(event["rolls"]["X × Othala"], [2])
        self.assertEqual(event["sides"]["X × Othala"], "Rune")
        self.assertEqual(event["origins"]["+X to Intelligence"], "Crafted")

    def test_unique_idol_help_and_emberforged_header(self):
        from catalog import UNIQUE_FLAVOUR

        for uid, name in [
            ("idol_vigil_ember", "The Vigil-Ember"),
            ("idol_rimeglass", "Rimeglass of the Deep Pass"),
        ]:
            base = p.UNIQUE[uid][1]
            rows = (
                [
                    "22% increased Holy Damage",
                    "5% increased Cast Speed",
                    "+25 to maximum Life",
                ]
                if uid == "idol_vigil_ember"
                else [
                    "22% increased Damage with Winter Orbs",
                    "Winter Orbs last 12% longer",
                    "+15% to Cold Resistance",
                ]
            )
            sample = "\n".join(
                [
                    name,
                    p.BASE[base] + " · Unique Idol",
                    "--------",
                    *rows,
                    "--------",
                    "Not for you? Two red idols and any rune.",
                    "--------",
                    UNIQUE_FLAVOUR[uid],
                ]
            )
            parsed = parse_item(
                sample,
                p.BASE,
                p.UNIQUE,
                BASE_IMPLICITS,
                BASE_FILTERS,
                p.PRIMAL_UNIQUES,
                UNIQUE_FLAVOUR,
            )
            self.assertEqual((parsed[1], parsed[4], parsed[5]), (uid, rows, []))
        sample = "Emberforged Gravecut\nTitan Edge\nRarity: Unique · Two-Handed Sword\nEmberforged: raised to the Core's measure\n--------\n87.5% increased damage on Critical Strikes\n--------\nAdds 43 to 96 Physical Damage\nOlder roll: Red Reawakening rolls it again in today's ranges"
        parsed = parse(sample)
        self.assertEqual(parsed[1:4], ("gravecut", "Unique", "Emberforged Gravecut"))
        self.assertEqual(parsed[4], ["Adds 43 to 96 Physical Damage"])

    def test_emberforged_deepwarden_keeps_mods_separate_from_patch_metadata(self):
        from unittest.mock import patch

        import service

        forged = (
            Path(__file__).parent / "fixtures" / "emberforged-deepwarden-lantern.txt"
        ).read_text(encoding="utf-8")
        ordinary = forged.removeprefix("Emberforged ").replace(
            "Emberforged: raised to the Core's measure\n", ""
        )
        for sample in (forged, ordinary):
            with (
                self.subTest(forged=sample == forged),
                patch.object(p, "foreground_game", return_value=True),
                patch("clipboard_item.fresh_text", return_value=sample),
                patch.object(service, "market", (None, [])),
                patch.object(service, "emit") as send,
            ):
                service.capture()
                self.assertEqual(send.call_args.args, ("item",))
                item = send.call_args.kwargs
                self.assertEqual(
                    (item["base"], item["uid"], item["rarity"]),
                    ("onyx_amulet", "deepwarden_lantern", "Unique"),
                )
                self.assertEqual(item["title"], sample.splitlines()[0])
                self.assertTrue(item["olderRoll"])
                self.assertEqual(item["implicit"], ["+12 to all Attributes"])
                self.assertEqual(
                    item["rolls"],
                    {
                        "+X to maximum Life": ["100"],
                        "X% increased Area Damage": ["89"],
                        "+X% to all Elemental Resistances": ["18"],
                    },
                )
                self.assertEqual(len(item["lines"]), 4)
                self.assertTrue(item["lines"][-1].startswith("Enemies you kill"))

    def test_older_roll_survives_refresh_and_clears_on_next_scan(self):
        from unittest.mock import patch

        import service

        fresh = "Gravecut\nTitan Edge\nRarity: Unique · Two-Handed Sword\n--------\nAdds 43 to 96 Physical Damage"
        legacy = (
            fresh + "\nOlder roll: Red Reawakening rolls it again in today's ranges"
        )
        with (
            patch.object(p, "foreground_game", return_value=True),
            patch("clipboard_item.fresh_text", side_effect=[legacy, fresh]),
            patch.object(service, "emit") as send,
            patch.object(service, "current", None),
        ):
            service.capture()
            self.assertTrue(send.call_args.kwargs["olderRoll"])
            service.item(*service.current, background=True)
            self.assertTrue(send.call_args.kwargs["olderRoll"])
            service.capture()
            self.assertFalse(send.call_args.kwargs["olderRoll"])

    def test_fixed_unique_text_does_not_add_mythic_roll(self):
        from unittest.mock import patch

        import service

        uid = "u200_mamushi_knuckles"
        name, base, mods = p.UNIQUE[uid]
        fixed = next(line for line in mods if line.startswith("Oath of Stillness"))
        sample = f"{name}\n{p.BASE[base]} · Unique Fist Weapon\n--------\n28% increased Damage with Fists and Claws · adds\n--------\n{fixed}\n218% increased Physical Damage · adds"
        with patch.object(service, "emit") as send:
            service.item(*parse(sample))
        self.assertEqual(
            send.call_args.kwargs["rolls"], {"X% increased Physical Damage": ["218"]}
        )

    def test_one_typo_with_independent_identity_evidence(self):
        for title, base in [
            ("Mamushk Knuckles", "Voidfists"),
            ("Mamushi Knuckles", "Voidfsts"),
        ]:
            self.assertEqual(
                parse(f"{title}\n{base} · Unique")[1], "u200_mamushi_knuckles"
            )
        corrected = parse(
            "Mamushi Knuckles\nVoidfists · Unique\n--------\n218% increazed Physical Damage"
        )
        self.assertEqual(corrected[4], ["218% increased Physical Damage"])
        self.assertIsNone(parse("Mamushk Knuckles\nVoidfsts · Unique"))

    def test_dwarven_rune_usage_footer_keeps_modifiers(self):
        from unittest.mock import patch

        import service

        text = (
            Path(__file__).parent / "fixtures" / "graniteoath-dwarven-rune.txt"
        ).read_text(encoding="utf-8")
        result = parse(text)
        self.assertEqual(result[:3], ("dwarven_rune", "", "Rare"))
        self.assertEqual(result[5], ["+12 to maximum Life"])
        with patch.object(service, "emit") as send:
            service.item(*result)
        expected = {
            "X% increased Spell Damage": ["12"],
            "X% increased Evasion Rating": ["11"],
            "X% increased Movement Speed": ["3"],
            "+X to Strength": ["10"],
        }
        payload = send.call_args.kwargs
        self.assertEqual(payload["rolls"], expected)
        self.assertTrue(all(payload["mods"].get(label) for label in expected))

        # Unrecognized, genuinely additional blocks still force identity-only.
        unknown = text.replace(text.splitlines()[-1], "+50 to Dexterity")
        diagnostics = {}
        result = parse_item(
            unknown,
            p.BASE,
            p.UNIQUE,
            BASE_IMPLICITS,
            BASE_FILTERS,
            base_types=BASE_TYPES,
            diagnostics=diagnostics,
        )
        self.assertEqual(result[4:6], ([], []))
        self.assertTrue(diagnostics["identity_only"])

    def test_invalid_export(self):
        for text in ("", "copied chat", "Title\nUnknown · Rare Chest", "x" * 32769):
            self.assertIsNone(parse(text))


if __name__ == "__main__":
    unittest.main()
