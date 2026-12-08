import hashlib
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, Mock, patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ladder_index import index as index_ladder
from ladder_sim import (
    SIMULATE,
    BuilderBatchTimeout,
    bounded_browser_batch,
    capture_provenance,
    is_builder_bundle,
    read_sim_profile,
    record_estimates,
    save_partial,
    simulate,
)


class LadderProvenance(unittest.TestCase):
    def test_records_the_script_bytes_and_data_actually_loaded(self):
        bundle = Mock(
            url="https://builder.lilshrimper.dev/app.js?v=691",
            ok=True,
            request=SimpleNamespace(resource_type="script"),
        )
        bundle.body.return_value = b"builder script"
        page = Mock()
        page.evaluate.return_value = {
            "schema": 34,
            "apiBuild": 102,
            "steamBuild": "26617933",
            "filesAt": "2026-12-04T12:23:09Z",
            "json": '{"apiBuild":102}',
        }
        self.assertTrue(is_builder_bundle(bundle))
        metadata = capture_provenance(page, [bundle])
        self.assertEqual(
            metadata["script"]["sha256"], hashlib.sha256(b"builder script").hexdigest()
        )
        self.assertEqual(metadata["game_data"]["apiBuild"], 102)
        self.assertEqual(
            metadata["game_data"]["sha256"],
            hashlib.sha256(b'{"apiBuild":102}').hexdigest(),
        )
        self.assertNotIn("json", metadata["game_data"])

    def test_missing_revision_is_not_guessed_from_live_ladder_or_profile(self):
        unrelated = Mock(
            url="https://example.com/app.js?v=691",
            ok=True,
            request=SimpleNamespace(resource_type="script"),
        )
        self.assertFalse(is_builder_bundle(unrelated))
        page = Mock()
        page.evaluate.return_value = None
        self.assertEqual(
            capture_provenance(page, [unrelated, unrelated]),
            {"script": None, "game_data": None},
        )

    def test_keeps_profile_version_separate_and_replaces_old_sim_metadata(self):
        ladder = {
            "sim_provenance": "old",
            "heroes": [
                {
                    "hero": "known",
                    "guardian_dps_median": 77,
                    "rupture_level": 42,
                    "updated_at": "different-from-input",
                },
                {"hero": "unknown"},
                {
                    "hero": "no-estimate",
                    "sim_profile_saved_on_build": 90,
                    "sim_context": {"profile_updated_at": "old"},
                    "sim_skill_damage": {"old": {"dps": 50, "by_type": None}},
                },
            ],
        }
        provenance = {"script": None, "game_data": {"apiBuild": 102}}
        record_estimates(
            ladder,
            {
                "known": (
                    120,
                    "arc",
                    20,
                    {},
                    {"arc": {"dps": 120, "by_type": {"Lightning": 120}}},
                ),
                "unknown": (95, "wave", None, {}),
            },
            {"known": 99},
            provenance,
            {"known": "2026-12-05T11:00:00Z"},
        )
        self.assertEqual(ladder["sim_provenance"], provenance)
        known, unknown, missing = ladder["heroes"]
        self.assertEqual(known["sim_profile_saved_on_build"], 99)
        self.assertEqual(known["guardian_dps_median"], 77)
        self.assertIsNone(unknown["sim_profile_saved_on_build"])
        self.assertNotIn("sim_profile_saved_on_build", missing)
        self.assertEqual(
            known["sim_context"],
            {"profile_updated_at": "2026-12-05T11:00:00Z", "rupture_level": 42},
        )
        self.assertIsNone(unknown["sim_context"]["profile_updated_at"])
        self.assertNotIn("sim_context", missing)
        self.assertEqual(
            known["sim_skill_damage"]["arc"]["by_type"], {"Lightning": 120}
        )
        self.assertNotIn("sim_skill_damage", unknown)
        self.assertNotIn("sim_skill_damage", missing)


class LadderProfileIsolation(unittest.TestCase):
    def test_unavailable_middle_profile_does_not_clear_other_estimates(self):
        league = "am2-sc-trade"
        heroes = [
            {"hero": uid, "has_build": True, "build": uid}
            for uid in ("first", "unavailable", "last")
        ]

        def read(uid):
            if uid == "unavailable":
                raise HTTPError(uid, 503, "upstream unavailable", None, None)
            return {"hero": uid, "league": league, "build": {"skills": []}}

        def evaluate(expression, batch=None):
            if batch is None:
                return {"apiBuild": 105, "json": '{"apiBuild":105}'}
            return [[hero["hero"], 500, "arc", 20, {}] for hero in batch]

        playwright = SimpleNamespace(Error=RuntimeError, sync_playwright=MagicMock())
        with (
            tempfile.TemporaryDirectory() as folder,
            patch("ladder_sim.read", side_effect=read),
            patch.dict(sys.modules, {"playwright.sync_api": playwright}),
            patch(
                "ladder_sim.bounded_browser_batch",
                side_effect=lambda _, b: evaluate(SIMULATE, b),
            ),
            redirect_stdout(io.StringIO()) as output,
        ):
            session = playwright.sync_playwright.return_value.__enter__.return_value
            chromium = session.chromium
            page = chromium.launch.return_value.new_page.return_value
            page.evaluate.side_effect = evaluate
            index = Path(folder) / "ladder.json"
            index.write_text(json.dumps({"league": league, "heroes": heroes}))
            simulate(folder)
            result = json.loads(index.read_text())

        self.assertEqual(
            [hero["sim_dps"] for hero in result["heroes"]], [500, None, 500]
        )
        self.assertEqual(result["sim_provenance"]["game_data"]["apiBuild"], 105)
        self.assertIn("Skipped 1/3 profiles (unavailable: 1)", output.getvalue())

    def test_rejects_mismatched_response_identity_and_transient_errors(self):
        hero = {"hero": "expected", "build": "profile.json"}
        league = "am2-hc-trade"
        for response, reason in (
            ({"hero": "wrong", "league": league, "build": {}}, "unverified"),
            ({"hero": "expected", "league": "other", "build": {}}, "unverified"),
            ({"hero": "expected", "league": league, "build": []}, "unverified"),
            (TimeoutError(), "unavailable"),
            (HTTPError("profile", 404, "missing", None, None), "not found"),
        ):
            with self.subTest(response=response), patch("ladder_sim.read") as read:
                if isinstance(response, Exception):
                    read.side_effect = response
                else:
                    read.return_value = response
                self.assertEqual(read_sim_profile(hero, league), (None, reason))

    def test_renderer_deadline_only_catches_execution_termination(self):
        session = Mock()
        playwright = SimpleNamespace(Error=RuntimeError)
        with patch.dict(sys.modules, {"playwright.sync_api": playwright}):
            session.send.return_value = {"result": {"value": [["h", 123, "arc"]]}}
            self.assertEqual(
                bounded_browser_batch(session, [{"hero": "h"}], timeout_ms=123),
                [["h", 123, "arc"]],
            )
            self.assertEqual(session.send.call_args.args[0], "Runtime.evaluate")
            self.assertEqual(session.send.call_args.args[1]["timeout"], 123)
            session.send.side_effect = RuntimeError(
                "Protocol error (Runtime.evaluate): Execution was terminated"
            )
            with self.assertRaises(BuilderBatchTimeout):
                bounded_browser_batch(session, [{"hero": "h"}])
            session.send.side_effect = RuntimeError("Browser closed")
            with self.assertRaisesRegex(RuntimeError, "Browser closed"):
                bounded_browser_batch(session, [{"hero": "h"}])

    def test_timeout_recovers_later_batches_only_on_identical_builder_source(self):
        league = "am2-sc-trade"
        heroes = [
            {"hero": str(i), "build": str(i), "has_build": True} for i in range(45)
        ]
        old_source = {"script": {"sha256": "a" * 64}, "game_data": {"apiBuild": 107}}
        for same_source in (True, False):
            with self.subTest(same_source=same_source):
                second_source = (
                    old_source
                    if same_source
                    else old_source | {"game_data": {"apiBuild": 108}}
                )
                first_page = Mock()
                browser = SimpleNamespace(sync_playwright=MagicMock())
                sessions = [
                    (first_page, "first", old_source),
                    (Mock(), "second", second_source),
                ]
                calls = []

                def evaluate(session, batch, seen=calls):
                    seen.append(session)
                    if len(seen) == 2:
                        raise BuilderBatchTimeout
                    return [[h["hero"], 321, "arc", None, {}, {}] for h in batch]

                with (
                    tempfile.TemporaryDirectory() as folder,
                    patch.dict(sys.modules, {"playwright.sync_api": browser}),
                    patch("ladder_sim.open_simulator_page", side_effect=sessions),
                    patch("ladder_sim.bounded_browser_batch", side_effect=evaluate),
                    patch(
                        "ladder_sim.read",
                        side_effect=lambda i: {
                            "hero": i,
                            "league": league,
                            "build": {},
                        },
                    ),
                ):
                    path = Path(folder) / "ladder.json"
                    checkpoint = Path(folder) / "partial.json"
                    path.write_text(json.dumps({"league": league, "heroes": heroes}))
                    if same_source:
                        simulate(folder, partial_path=checkpoint)
                        self.assertEqual(calls, ["first", "first", "second"])
                        output = json.loads(path.read_text())
                    else:
                        with self.assertRaisesRegex(RuntimeError, "source changed"):
                            simulate(folder, partial_path=checkpoint)
                        self.assertEqual(calls, ["first", "first"])
                        output = json.loads(checkpoint.read_text())
                    first_page.close.assert_called_once()
                    self.assertTrue(output["sim_partial"])
                    self.assertEqual(output["sim_provenance"], old_source)
                    by_hero = {h["hero"]: h["sim_dps"] for h in output["heroes"]}
                    self.assertEqual(by_hero["0"], 321)
                    self.assertIsNone(by_hero["20"])
                    self.assertEqual(by_hero["44"], 321 if same_source else None)

    def test_only_exact_cached_profile_avoids_a_second_source_read(self):
        league = "am2-sc-trade"
        hero = {
            "hero": "fixture",
            "build": "profile.json",
            "updated_at": "2026-12-07T18:43:00.1234567Z",
        }
        profile = {
            "hero": hero["hero"],
            "league": league,
            "updated_at": "2026-12-07T19:43:00.1234567+01:00",
            "build": {"skills": [], "items": []},
        }
        with patch("ladder_sim.read", return_value=profile) as read:
            fresh = read_sim_profile(hero, league, keep_payload=True)
            read.reset_mock()
            cached = read_sim_profile(hero, league, keep_payload=True, cached=profile)
            self.assertEqual(cached, fresh)
            read.assert_not_called()
            for mismatch in (
                {"updated_at": "2026-12-07T18:43:00.1234568Z"},
                {"updated_at": None},
                {"league": "am2-hc-trade"},
                {"hero": "different"},
            ):
                with self.subTest(mismatch=mismatch):
                    read.reset_mock()
                    self.assertEqual(
                        read_sim_profile(
                            hero, league, keep_payload=True, cached=profile | mismatch
                        ),
                        fresh,
                    )
                    read.assert_called_once_with("profile.json")

    def test_checkpoint_retains_only_current_estimates_and_provenance(self):
        snapshot = {
            "time": "latest",
            "heroes": [{"hero": "done"}, {"hero": "pending", "sim_dps": 999}],
        }
        provenance = {"script": {"sha256": "a" * 64}, "game_data": {"apiBuild": 107}}
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "partial.json"
            estimates = {"done": (456, "arc", None, {})}
            save_partial(path, json.dumps(snapshot), estimates, {}, {}, {})
            self.assertFalse(path.exists())
            save_partial(path, json.dumps(snapshot), estimates, {}, provenance, {})
            saved = json.loads(path.read_text())
            self.assertEqual(saved["time"], "latest")
            self.assertTrue(saved["sim_partial"])
            self.assertEqual(saved["sim_provenance"], provenance)
            self.assertEqual([row["sim_dps"] for row in saved["heroes"]], [456, None])
            self.assertFalse(path.with_suffix(".tmp").exists())

    def test_simulation_reuses_exact_payload_and_saves_capture_even_if_builder_fails(
        self,
    ):
        league = "am2-sc-trade"
        timestamp = "2026-12-07T18:43:00.1234567Z"
        drift = "2026-12-07T18:43:00.1234568Z"
        raw_build = {"items": [], "skills": [], "passive_nodes": [], "hotbar": [""]}
        primary = {
            "hero": "primary",
            "has_build": True,
            "build": "primary",
            "updated_at": timestamp,
        }

        def profile(uid, time=timestamp):
            return {
                "hero": uid,
                "league": league,
                "updated_at": time,
                "build": raw_build,
            }

        def index_read(path):
            if path == f"ladder/{league}.json":
                return {"generated_at": timestamp, "heroes": [primary]}
            if path == f"meta/{league}.json":
                return {"keystones": []}
            if path == "primary":
                return profile(path)
            raise AssertionError(f"Unexpected primary read: {path}")

        def evaluate(expression, batch=None):
            if batch is None:
                return {"apiBuild": 105, "json": '{"apiBuild":105}'}
            self.assertTrue(all("archive_payload" not in hero for hero in batch))
            raise RuntimeError("Builder unavailable after the reads")

        playwright = SimpleNamespace(Error=RuntimeError, sync_playwright=MagicMock())
        with (
            tempfile.TemporaryDirectory() as folder,
            patch("ladder_index.read", side_effect=index_read) as reads,
            patch(
                "ladder_sim.read",
                side_effect=lambda uid: profile(
                    uid, drift if uid == "moved" else timestamp
                ),
            ) as sim_reads,
            patch.dict(sys.modules, {"playwright.sync_api": playwright}),
            patch(
                "ladder_sim.bounded_browser_batch",
                side_effect=lambda _, b: evaluate(SIMULATE, b),
            ),
            redirect_stdout(io.StringIO()),
        ):
            capture = index_ladder(folder, league)
            index_path = Path(folder) / "ladder.json"
            original = json.loads(index_path.read_text())
            known = original["heroes"][0]["profile_archive"]
            for uid in ("recovered", "moved"):
                original["heroes"].append(dict(primary, hero=uid, build=uid))
            index_path.write_text(json.dumps(original))
            self.assertEqual(reads.call_count, 3)
            session = playwright.sync_playwright.return_value.__enter__.return_value
            page = session.chromium.launch.return_value.new_page.return_value
            page.evaluate.side_effect = evaluate

            with self.assertRaisesRegex(RuntimeError, "Builder unavailable"):
                simulate(folder, archive_capture=capture)

            result = json.loads(index_path.read_text())
            indexed = {h["hero"]: h for h in result["heroes"]}
            self.assertEqual(indexed["primary"]["profile_archive"], known)
            self.assertNotIn("profile_archive", indexed["moved"])
            recovered = indexed["recovered"]["profile_archive"]
            self.assertEqual(indexed["recovered"]["archive_state"], "saved")
            artifact = json.loads(
                (Path(folder) / "ladder-profiles" / (recovered + ".json")).read_text()
            )
            self.assertEqual(artifact["updated_at"], timestamp)
            self.assertEqual(artifact["build"]["hotbar"], [""])
            self.assertIsNone(artifact["tree_archive"])
            self.assertNotIn("archive_payload", index_path.read_text())
            self.assertEqual(
                result["profile_archive_coverage"], {"saved": 2, "public": 3}
            )
            self.assertEqual(reads.call_count, 3)
            self.assertEqual(sim_reads.call_count, 3)
