from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_wiki_patch_data import MAX_BYTES, comparison, json_bytes


def stat(name, value, *, tags=()):
    return {"Stat": name, "Mode": "Inc", "Tags": list(tags), "Value": value}


def row(identity, name, **fields):
    return {"Id": identity, "Name": name, **fields}


def archive(build):
    before = build == 102
    life = stat("Life", -12 if before else -3)
    oath = row("oath_1", "Oath of the Edge", Mods=[life])
    return {
        "skills.json": {
            "skills": [
                row(
                    "winterorb",
                    "Winter Orb",
                    Late2From=18 if before else 13,
                    Cooldown=2 if before else 3,
                    HitStop=1 if before else 2,
                    _internal=1 if before else 2,
                ),
            ]
        },
        "late2.json": {
            "skills": {"winterorb": {"From": 18 if before else 13, "At": 20, "Mult": 2}}
        },
        "supports.json": {
            "supports": [
                row(
                    "skyward",
                    "Skyward Oath",
                    Mods=[
                        stat(
                            "Damage",
                            24 if before else 12,
                            tags=("Area", "Spell") if before else ("Spell", "Area"),
                        ),
                    ],
                ),
            ]
        },
        "passive_tree.json": {
            "nodes": [
                row(
                    "stitched",
                    "Stitched Flesh",
                    Fp="old" if before else "new",
                    Mods=[
                        stat("Life", 2 if before else 3),
                        stat("Life", 5 if before else 6),
                        stat("Armour", 10 if before else 11),
                        stat("Dex", 1, tags=("Attack",) if before else ("Spell",)),
                    ],
                ),
                row("only_old" if before else "only_new", "Unmatched", Mods=[]),
            ]
        },
        "oath_masteries.json": {
            "Masteries": [
                row("the_edge", "Mastery of Edge", Oaths=[oath]),
                row("the_edge_copy", "Mastery of Edge", Oaths=[oath]),
            ]
        },
    }


def fetch(build, filename):
    return archive(build)[filename]


class OfficialBuildDeltaTest(unittest.TestCase):
    def test_future_direct_summon_fields_keep_historical_export_and_ignore_other_fields(
        self,
    ):
        def changed(build, filename):
            data = fetch(build, filename)
            if filename == "skills.json":
                old = build % 2 == 0
                minion = {
                    "Count": 1 if old else 2,
                    "DamageMult": 1.65 if old else 2.6,
                    "AttackEvery": 1 if old else 0.85,
                    "LevelDamage": 0.08 if old else 0.1,
                    "Cap": 3 if old else 4,
                    "SummonFx": "Old" if old else "New",
                }
                data["skills"].extend(
                    [
                        row(
                            "zombie",
                            "Zombie",
                            Delivery="Summon",
                            Tags=["Minion"],
                            Minion=minion,
                        ),
                        row(
                            "hybrid",
                            "Hybrid",
                            Delivery="Melee",
                            Tags=["Minion"],
                            Minion=minion,
                        ),
                        row(
                            "rally",
                            "Rally",
                            Delivery="Summon",
                            Tags=["Duration"],
                            Minion=minion,
                        ),
                        row(
                            "bad",
                            "Bad",
                            Delivery="Summon",
                            Tags=["Minion"],
                            Minion={
                                "Count": "1" if old else 2,
                                "DamageMult": 0 if old else 2,
                                "AttackEvery": True if old else 1,
                            },
                        ),
                    ]
                )
            return data

        def rows(start, end):
            return [
                (r["id"], r["field"], r["before"], r["after"])
                for r in comparison(start, end, fetch=changed)["changes"]
                if r["field"].startswith("Minion.")
            ]

        self.assertEqual(
            rows(113, 114),
            [
                (id, "Minion.LevelDamage", 0.1, 0.08)
                for id in ("hybrid", "rally", "zombie")
            ],
        )
        self.assertEqual(
            rows(114, 115),
            [
                ("hybrid", "Minion.LevelDamage", 0.08, 0.1),
                ("rally", "Minion.LevelDamage", 0.08, 0.1),
                ("zombie", "Minion.LevelDamage", 0.08, 0.1),
                ("zombie", "Minion.Count", 1, 2),
                ("zombie", "Minion.DamageMult", 1.65, 2.6),
                ("zombie", "Minion.AttackEvery", 1, 0.85),
            ],
        )

    def test_exact_endpoint_provenance_shapes_and_types(self):
        diff = comparison(102, 103, fetch=fetch)
        self.assertEqual(diff["schema"], "patch-data-v1")
        self.assertEqual(diff["source"], "official-game-archive")
        self.assertEqual(diff["granularity"], "archive-endpoints")
        for key, build in (("from", 102), ("to", 103)):
            self.assertEqual(
                diff[key],
                {
                    "build": build,
                    "url": f"https://api.playbrokenoath.com/v1/static/b{build}/game_data/",
                    "hotfix": None,
                },
            )
        changes = diff["changes"]
        self.assertEqual(diff["totalChanges"], 5)
        self.assertFalse(diff["truncated"])
        self.assertEqual(
            [(r["file"], r["field"], r["before"], r["after"]) for r in changes],
            [
                ("skills.json", "Cooldown", 2, 3),
                ("late2.json", "From", 18, 13),
                ("supports.json", "Mods[Damage,Inc,Area,Spell].Value", 24, 12),
                ("passive_tree.json", "Mods[Armour,Inc].Value", 10, 11),
                ("oath_masteries.json", "Mods[Life,Inc].Value", -12, -3),
            ],
        )
        self.assertEqual(changes[1]["table"], "skills")
        self.assertEqual(changes[-1]["id"], "oath_1")

    def test_caps_output_without_hiding_total_and_ignores_record_order(self):
        def reversed_fetch(build, filename):
            table = fetch(build, filename)
            for value in table.values():
                if isinstance(value, list):
                    value.reverse()
                    for row in value:
                        row.get("Mods", []).reverse()
            return table

        a = comparison(102, 103, fetch=fetch, limit=3)
        b = comparison(102, 103, fetch=reversed_fetch, limit=3)
        self.assertEqual(a, b)
        self.assertEqual(len(a["changes"]), 3)
        self.assertEqual(a["totalChanges"], 5)
        self.assertTrue(a["truncated"])

    def test_trigger_parameter_changes_compare_only_matching_syntax(self):
        def changed(build, filename):
            data = fetch(build, filename)
            if filename == "supports.json":
                row = data["supports"][0]
                row["Mods"].append(
                    {
                        "Stat": "Trigger",
                        "Mode": "Trigger",
                        "Tags": [
                            "Crit",
                            "SkySwords",
                            "Count=2",
                            f"Pct={24 if build == 102 else 12}",
                        ],
                        "Value": 100,
                        "Value2": 1 if build == 102 else 0,
                    }
                )
            return data

        changes = comparison(102, 103, fetch=changed)["changes"]
        trigger = [item for item in changes if ".Tags." in item["field"]]
        self.assertEqual(len(trigger), 1)
        self.assertTrue(trigger[0]["field"].endswith(".Tags.Pct"))
        self.assertEqual((trigger[0]["before"], trigger[0]["after"]), (24, 12))
        self.assertFalse(any(item["field"].endswith(".Value2") for item in changes))

    def test_rejects_fields_exceeding_consumer_text_bounds(self):
        def changed(build, filename):
            data = fetch(build, filename)
            if filename == "supports.json":
                data["supports"][0]["Description"] = (
                    "shown" if build == 102 else "x" * 601
                )
            return data

        changes = comparison(102, 103, fetch=changed)["changes"]
        self.assertEqual(len(changes), 5)
        self.assertNotIn("Description", [item["field"] for item in changes])

    def test_text_rows_preserve_prose_meaning_without_archive_line_breaks(self):
        def changed(build, filename):
            data = fetch(build, filename)
            if filename == "supports.json":
                data["supports"][0]["Description"] = (
                    "One cast.\n\tOld behavior."
                    if build == 102
                    else "One cast. New behavior."
                )
            if filename == "passive_tree.json":
                data["nodes"][0]["Text"] = (
                    "A line.\r\n Another line."
                    if build == 102
                    else "A line. Another line."
                )
            return data

        changes = comparison(102, 103, fetch=changed)["changes"]
        note = next(item for item in changes if item["field"] == "Description")
        self.assertEqual(note["before"], "One cast. Old behavior.")
        self.assertEqual(note["after"], "One cast. New behavior.")
        self.assertNotIn("Text", [item["field"] for item in changes])

    def test_long_multibyte_values_use_the_wire_byte_cap(self):
        def changed(build, filename):
            data = fetch(build, filename)
            if filename == "supports.json":
                value = ("\U0001f680" if build == 102 else "\U0001f6f0") * 300
                data["supports"] = [
                    row(f"row_{i:03d}", f"Row {i}", Description=value)
                    for i in range(150)
                ]
            return data

        diff = comparison(102, 103, fetch=changed)
        self.assertEqual(diff["totalChanges"], 154)
        self.assertTrue(diff["truncated"])
        self.assertGreater(len(diff["changes"]), 90)
        self.assertLessEqual(len(json_bytes(diff)), MAX_BYTES)

    def test_failure_does_not_infer_when_a_table_is_malformed(self):
        def bad(build, filename):
            data = fetch(build, filename)
            if build == 103 and filename == "supports.json":
                data["supports"] *= 2
            return data

        with self.assertRaisesRegex(ValueError, "duplicate"):
            comparison(102, 103, fetch=bad)
        with self.assertRaisesRegex(ValueError, "oldest first"):
            comparison(103, 102, fetch=bad)


if __name__ == "__main__":
    unittest.main()
