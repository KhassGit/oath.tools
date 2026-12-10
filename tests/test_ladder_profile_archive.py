import json
import pathlib
import tempfile
import unittest

from scripts import ladder_profile_archive as archive


def import_index():
    import sys

    sys.path.insert(0, str(pathlib.Path.cwd() / "scripts"))
    try:
        import ladder_index
    finally:
        sys.path.pop(0)
    return ladder_index


class ProfileCaptureTests(unittest.TestCase):
    def setUp(self):
        self.league = "am2-sc-trade"
        self.row = {"hero": "abcdef", "updated_at": "2026-12-05T12:00:00.012345Z"}
        self.profile = {
            **self.row,
            "league": self.league,
            "saved_on_build": 103,
            "session": "never keep this",
            "build": {
                "tree_version": 27,
                "passive_nodes": ["foo"],
                "skills": [{"skill": "arc", "supports": ["bolt"], "session": "omit"}],
                "items": [
                    {
                        "base": "corona",
                        "rarity": "Unique",
                        "affixes": [
                            {"id": "life", "value": 82.4, "ip": "not for archive"}
                        ],
                    }
                ],
                "ascendancy": {"nodes": ["bar"], "tree_version": 13},
                "gem_levels": {"arc": 12},
                "account": "never keep this",
            },
        }

    def test_strict_same_profile_and_projection(self):
        data = archive.project(self.profile, self.row, self.league)
        self.assertEqual(
            data["build"]["items"][0]["affixes"], [{"id": "life", "value": 82.4}]
        )
        self.assertEqual(data["build"]["passive_nodes"], ["foo"])
        self.assertEqual(data["build"]["gem_levels"], {"arc": 12})
        self.assertNotIn("never keep this", str(data))
        self.assertNotIn("omit", str(data))
        self.assertNotIn("not for archive", str(data))
        with tempfile.TemporaryDirectory() as root:
            a = archive.write_object(root, data)
            self.assertEqual(a, archive.write_object(root, data))
            path = pathlib.Path(root) / "ladder-profiles" / (a + ".json")
            self.assertEqual(data, json.loads(path.read_text()))
        for changed in (
            {"hero": "wrong"},
            {"league": "am2-hc-trade"},
            {"updated_at": "2026-12-05T12:00:00.012346Z"},
        ):
            with self.assertRaises(ValueError):
                archive.project(self.profile | changed, self.row, self.league)

    def test_archives_public_sworn_oaths_without_guessing_an_absent_or_invalid_map(
        self,
    ):
        original = self.profile["build"]
        self.assertNotIn(
            "oaths", archive.project(self.profile, self.row, self.league)["build"]
        )
        for value in (
            {"om_class_mage": "oath_mage_far_reach", "om_class_warrior": "hidden"},
            {},
        ):
            profile = self.profile | {"build": original | {"oaths": value}}
            self.assertEqual(
                archive.project(profile, self.row, self.league)["build"]["oaths"], value
            )
        for value in (
            None,
            ["oath"],
            {"om_class_mage": {"value": "oath_mage_far_reach"}},
            {"om_class_mage": "not an identifier"},
            {"__proto__": "oath_mage_far_reach"},
            {"om_class_mage": "constructor"},
            {f"om_{i}": "oath_passive" for i in range(archive.MAX_SWORN_OATHS + 1)},
        ):
            profile = self.profile | {"build": original | {"oaths": value}}
            data = archive.project(profile, self.row, self.league)["build"]
            self.assertNotIn("oaths", data)
            self.assertEqual(len(data["items"]), 1)

    def test_keeps_the_public_hidden_runes_flag_without_recording_hidden_runes(self):
        original = self.profile["build"]
        item = original["items"][0]
        profile = self.profile | {
            "build": original
            | {
                "items": [
                    item | {"runes_hidden": True, "runes": ["should_not_be_stored"]},
                    item | {"runes": ["public_rune"]},
                ]
            }
        }
        hidden, visible = archive.project(profile, self.row, self.league)["build"][
            "items"
        ]
        self.assertIs(hidden["runes_hidden"], True)
        self.assertEqual(hidden["runes"], [])
        self.assertNotIn("runes_hidden", visible)
        self.assertEqual(visible["runes"], ["public_rune"])

    def test_official_empty_slots_keep_positions_without_relaxing_other_ids(
        self,
    ):
        profile = self.profile | {
            "build": self.profile["build"]
            | {
                "skills": [{"skill": "arc", "supports": ["", "bolt", "", "echo"]}],
                "hotbar": ["", "arc", "", "bolt"],
            },
        }
        projected = archive.project(profile, self.row, self.league)
        self.assertEqual(
            projected["build"]["skills"][0]["supports"], ["", "bolt", "", "echo"]
        )
        self.assertEqual(
            projected["build"]["items"],
            archive.project(self.profile, self.row, self.league)["build"]["items"],
        )
        broken_hero = self.row | {"updated_at": "2026-12-05T12:00:00.012346Z"}
        with self.assertRaisesRegex(ValueError, "Profile moved"):
            archive.project(profile, broken_hero, self.league)
        self.assertEqual(projected["build"]["hotbar"], ["", "arc", "", "bolt"])
        with self.assertRaisesRegex(ValueError, "Invalid build identifier"):
            archive.project(
                profile | {"build": profile["build"] | {"passive_nodes": [""]}},
                self.row,
                self.league,
            )
        for malformed in (None, " ", "bad/identifier", {"id": "bolt"}):
            with self.assertRaisesRegex(ValueError, "Invalid build identifier"):
                archive.project(
                    profile | {"build": profile["build"] | {"hotbar": [malformed]}},
                    self.row,
                    self.league,
                )
            skills = [{"skill": "arc", "supports": [malformed]}]
            with self.assertRaisesRegex(ValueError, "Invalid build identifier"):
                archive.project(
                    profile | {"build": profile["build"] | {"skills": skills}},
                    self.row,
                    self.league,
                )

    def test_tree_requires_saved_game_revision_and_allocation_match(self):
        exact = archive.project(self.profile, self.row, self.league)
        raw = {"Version": 27, "nodes": [{"Id": "foo", "X": 12, "Y": 34}]}
        matching = archive.tree_data(raw, 103)
        older_same_revision = archive.tree_data(raw, 102)
        unknown = archive.project(
            self.profile | {"saved_on_build": None, "game_build": 103},
            self.row,
            self.league,
        )
        self.assertTrue(archive.matching_tree(matching, exact))
        self.assertFalse(archive.matching_tree(older_same_revision, exact))
        self.assertFalse(archive.matching_tree(matching, unknown))
        self.assertFalse(archive.matching_tree(matching | {"nodes": []}, exact))

    def test_bootstrap_budget_walks_entire_population_not_top_ranks(self):
        rows = [
            self.row | {"hero": str(i), "has_build": True, "build": "some"}
            for i in range(157)
        ]
        old = {r["hero"]: r | {"skill_links": {}} for r in rows}
        visited = set()
        for hour in range(3):
            selected = archive.retry_set(rows, old)
            visited |= selected
            for key in selected:
                old[key]["archive_attempt"] = f"01:{hour}Z"
        self.assertEqual(visited, set(old))

    def test_index_keeps_every_rank_when_public_profiles_move_or_disappear(self):
        from unittest.mock import patch

        ladder_index = import_index()
        rows = [
            self.row | {"rank": 1, "build": "source-one", "has_build": True},
            self.row
            | {"rank": 2, "hero": "changed", "build": "source-two", "has_build": True},
            self.row
            | {
                "rank": 3,
                "hero": "missing",
                "build": "source-three",
                "has_build": True,
            },
            self.row | {"rank": 4, "hero": "private", "has_build": False},
        ]

        def read(path):
            if path.startswith("ladder/"):
                return {"generated_at": self.row["updated_at"], "heroes": rows}
            if path.startswith("meta/"):
                return {"keystones": []}
            if path == "source-one":
                return self.profile | {
                    "build": self.profile["build"]
                    | {
                        "skills": [
                            {"skill": "arc", "supports": ["", "bolt", "", "None"]}
                        ],
                    }
                }
            if path == "source-two":
                return self.profile | {
                    "hero": "changed",
                    "updated_at": "2026-12-05T13:00:00Z",
                }
            raise OSError("Unpublished")

        with tempfile.TemporaryDirectory() as root:
            remembered = {}
            with patch.object(ladder_index, "read", side_effect=read):
                ladder_index.index(
                    root, self.league, remember_profile=remembered.__setitem__
                )
            self.assertEqual(remembered, {"source-one": read("source-one")})
            document = json.loads((pathlib.Path(root) / "ladder.json").read_text())
            self.assertEqual(
                [hero["rank"] for hero in document["heroes"]], [1, 2, 3, 4]
            )
            self.assertEqual(
                document["profile_archive_coverage"], {"saved": 1, "public": 3}
            )
            first = document["heroes"][0]
            self.assertEqual(first["gems"], ["arc", "bolt"])
            self.assertEqual(first["skill_links"], {"arc": ["bolt"]})
            profile_file = (
                pathlib.Path(root)
                / "ladder-profiles"
                / (first["profile_archive"] + ".json")
            )
            profile = json.loads(profile_file.read_text())
            self.assertEqual(
                profile["build"]["skills"][0]["supports"], ["", "bolt", "", "None"]
            )

            self.assertEqual(document["heroes"][1]["archive_state"], "unverified")
            self.assertEqual(document["heroes"][2]["archive_state"], "unavailable")
            self.assertNotIn("profile_archive", document["heroes"][3])

    def run_index(self, rows, profiles, previous=None, *, meta=None):
        """Use an in-memory staging file and stub all public reads."""
        from unittest.mock import patch

        ladder_index = import_index()
        stamp = "2026-12-05T13:00:00Z"

        def read(path):
            if path.startswith("ladder/"):
                return {"generated_at": stamp, "heroes": rows}
            if path.startswith("meta/"):
                if isinstance(meta, Exception):
                    raise meta
                return meta if meta is not None else {"keystones": []}
            if path in profiles:
                return profiles[path]
            raise OSError("Temporary public profile outage")

        with tempfile.TemporaryDirectory() as root:
            file = pathlib.Path(root) / "ladder.json"
            if previous is not None:
                file.write_text(json.dumps(previous))
            with patch.object(ladder_index, "read", side_effect=read):
                try:
                    ladder_index.index(root, self.league)
                except ValueError:
                    if previous is None:
                        self.assertFalse(file.exists())
                    else:
                        self.assertEqual(json.loads(file.read_text()), previous)
                    raise
            return json.loads(file.read_text())

    def test_late_or_malformed_season_meta_does_not_block_ranks(self):
        row = self.row | {"rank": 1, "build": "source-one", "has_build": True}
        profiles = {"source-one": self.profile}
        for meta in (
            OSError("season meta not published"),
            {},
            {"keystones": [{"id": 7}]},
        ):
            with self.subTest(meta=meta):
                first = self.run_index([row], profiles, meta=meta)
                [hero] = first["heroes"]
                self.assertEqual(hero["rank"], 1)
                self.assertEqual(hero["skill_links"], {"arc": ["bolt"]})
                self.assertNotIn("keys", hero)
                self.assertIn("profile_archive", hero)
                self.assertFalse(first["keystone_catalog_available"])

        catalog = {"keystones": [{"id": "foo"}]}
        stalled = self.run_index([row], {}, first, meta=catalog)
        self.assertEqual(
            stalled["heroes"][0]["profile_archive"], hero["profile_archive"]
        )
        self.assertNotIn("keys", stalled["heroes"][0])
        recovered = self.run_index([row], profiles, stalled, meta=catalog)
        self.assertEqual(recovered["heroes"][0]["keys"], ["foo"])
        self.assertTrue(recovered["keystone_catalog_available"])
        interrupted = self.run_index([row], {}, recovered, meta=OSError("temporary"))
        self.assertEqual(interrupted["heroes"][0]["keys"], ["foo"])
        self.assertFalse(interrupted["keystone_catalog_available"])

    def test_incomplete_archival_schema_still_refreshes_exact_ordinary_summary(self):
        row = self.row | {"rank": 1, "build": "source-one", "has_build": True}
        build = self.profile["build"] | {
            "items": [
                {"base": "corona", "rarity": "Unique", "unique": "ash", "affixes": None}
            ]
        }
        build.pop("passive_nodes")
        data = self.run_index([row], {"source-one": self.profile | {"build": build}})
        [hero] = data["heroes"]
        self.assertEqual(data["covered"], 1)
        self.assertEqual(data["profile_archive_coverage"], {"saved": 0, "public": 1})
        self.assertEqual(hero["gear_keys"], [["corona", "ash", "Unique"]])
        self.assertEqual(hero["skill_links"], {"arc": ["bolt"]})
        self.assertEqual(hero["archive_state"], "unverified")

    def test_partial_outage_keeps_exact_coverage_without_borrowing_old_changed_gear(
        self,
    ):
        row = self.row | {"rank": 1, "build": "source-one", "has_build": True}
        changed = row | {"rank": 2, "hero": "changed", "build": "source-two"}
        old = changed | {
            "updated_at": "2026-12-05T10:00:00Z",
            "worn": ["wrong old gear"],
            "skill_links": {"obsolete": []},
        }
        partial = self.profile | {
            "build": self.profile["build"] | {"passive_nodes": None}
        }
        data = self.run_index(
            [row, changed], {"source-one": partial}, {"heroes": [old]}
        )
        self.assertEqual(data["covered"], 1)
        self.assertEqual([hero["rank"] for hero in data["heroes"]], [1, 2])
        self.assertNotIn("worn", data["heroes"][1])
        self.assertNotIn("skill_links", data["heroes"][1])

    def test_total_outage_never_replaces_usable_index_but_first_start_has_ranks(self):
        row = self.row | {"rank": 1, "build": "source-one", "has_build": True}
        old = row | {
            "updated_at": "2026-12-05T10:00:00Z",
            "worn": ["good old index"],
            "skill_links": {"arc": []},
        }
        previous = {"heroes": [old]}
        with self.assertRaisesRegex(ValueError, "keeping the last usable index"):
            self.run_index([row], {}, previous)
        self.assertEqual(self.run_index([row], {})["covered"], 0)

        data = self.run_index([row | {"has_build": False, "build": None}], {}, previous)
        self.assertEqual(data["profile_archive_coverage"], {"saved": 0, "public": 0})
        self.assertNotIn("worn", data["heroes"][0])
        self.assertEqual(self.run_index([], {}, previous)["heroes"], [])

    def test_no_reuse_when_same_timestamp_points_to_different_profile(self):
        row = self.row | {"rank": 1, "build": "source-one", "has_build": True}
        old = row | {"build": "old-source", "worn": ["wrong gear"], "skill_links": {}}
        with self.assertRaisesRegex(ValueError, "keeping the last usable index"):
            self.run_index([row], {}, {"heroes": [old]})

        for mismatch in (
            {"hero": "other"},
            {"league": "am2-hc-trade"},
            {"updated_at": "2026-12-05T12:00:00.0123451Z"},
        ):
            with self.subTest(mismatch=mismatch):
                data = self.run_index([row], {"source-one": self.profile | mismatch})
                self.assertEqual(data["covered"], 0)
                self.assertEqual(data["heroes"][0]["archive_state"], "unverified")
