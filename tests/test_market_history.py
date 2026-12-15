"""Protect the published history against transient pages and partial updates."""

import datetime as dt
import gzip
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from email.utils import format_datetime
from io import BytesIO, StringIO
from pathlib import Path
from threading import Event
from unittest.mock import call, patch
from urllib.error import HTTPError

import brotli

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import market_history as history

LEAGUE = "am2-sc-trade"
OLD = "2026-12-05T05:30:00+00:00"
NEW = "2026-12-05T05:35:00+00:00"
fetch_transport = history.fetch


def index(stamp=NEW, files=None):
    files = ["page-1.json"] if files is None else files
    return {
        "league": LEAGUE,
        "generated_at": stamp,
        "total": len(files),
        "files": files,
        "capped": False,
    }


def page(stamp=NEW, league=LEAGUE, number=1, key="listing-a"):
    return {
        "league": league,
        "generated_at": stamp,
        "page": number,
        "count": 1,
        "listings": [
            {
                "id": key,
                "base": "ring",
                "rarity": "Magic",
                "seller": "fixture",
                "price_resources": {"gloomsilver": 1},
                "price_gold": 0,
                "item": {},
            }
        ],
    }


class MarketHistory(unittest.TestCase):
    def setUp(self):
        self.sleep = self.enterContext(patch.object(history.time, "sleep"))
        self.fetch = self.enterContext(patch.object(history, "fetch"))
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def test_bad_bytes_retry_entire_generation_and_archive_once(self):
        bad = UnicodeDecodeError("utf-8", b"\x83", 0, 1, "invalid start byte")
        self.fetch.side_effect = [index(OLD), bad, index(), page(), index()]
        history.record(self.folder, LEAGUE)
        self.sleep.assert_called_once_with(2)
        self.assertEqual(self.fetch.call_args_list[0], self.fetch.call_args_list[2])
        paths = list(self.folder.glob("hours/*/*.json"))
        self.assertEqual(len(paths), 1)
        newest = json.loads(paths[0].read_text())
        self.assertEqual(newest["time"], NEW)
        self.assertEqual(newest["rows"][0][5:8], [1, 1, 1])

    def test_publishes_separate_forge_quotes_without_changing_general_rows(self):
        def unique(key, price, item):
            row = page(key=key)["listings"][0]
            return dict(
                row,
                base="ONYX_AMULET",
                unique="Deepwarden_Lantern",
                rarity="Unique",
                price_resources={"rivenstone": price},
                slot="Amulet",
                item=item,
            )

        listings = {
            row["id"]: row
            for row in (
                unique("regular", 4, {"forged79": 0, "count": 2}),
                unique("emberforged", 100, {"forged79": 2}),
                unique("unknown", 50, {}),
                unique("boolean", 60, {"forged79": False}),
            )
        }
        old = {"time": OLD, "directQuotes": True, "rows": []}
        file = self.folder / "history.json"
        file.write_text(json.dumps({"2026-12-04": old}))
        observed_at = dt.datetime.fromisoformat(NEW)
        self.assertTrue(
            history.record(
                self.folder, LEAGUE, read=lambda *_: (index(), observed_at, listings)
            )
        )
        documents = json.loads(file.read_text())
        self.assertEqual(documents["2026-12-04"], old)
        current = documents["2026-12-05"]
        self.assertEqual(current["rows"][0][5:8], [55, 2, 4])
        self.assertEqual(
            current["uniqueVariantRows"],
            [
                ["onyx_amulet", "deepwarden_lantern", 0, "rivenstone", 2, 2, 1, 1],
                ["onyx_amulet", "deepwarden_lantern", 2, "rivenstone", 100, 100, 1, 1],
            ],
        )
        recent = json.loads((self.folder / "recent-hours.json").read_text())
        recent_current = next(row for row in recent.values() if row["time"] == NEW)
        self.assertEqual(
            recent_current["uniqueVariantRows"], current["uniqueVariantRows"]
        )

    def test_mixed_pages_at_identical_total_never_publish(self):
        self.fetch.side_effect = [index(), page(OLD)] * 4
        with self.assertRaises(history.SnapshotChanged):
            history.record(self.folder, LEAGUE)
        self.assertEqual(list(self.folder.iterdir()), [])
        self.assertEqual(self.sleep.call_args_list, [call(2), call(5), call(125)])

    def test_cache_rollover_gets_one_retry_after_the_edge_cache_window(self):
        self.fetch.side_effect = [index(), page(OLD)] * 3 + [index(), page(), index()]
        history.record(self.folder, LEAGUE)
        self.assertEqual(self.sleep.call_args_list, [call(2), call(5), call(125)])
        daily = json.loads((self.folder / "history.json").read_text())
        self.assertEqual(daily["2026-12-05"]["time"], NEW)

    def test_invalid_page_does_not_trigger_a_long_retry(self):
        self.fetch.side_effect = [index(), page(league="am2-hc-trade")] * 3
        with self.assertRaises(history.SnapshotChanged):
            history.record(self.folder, LEAGUE)
        self.assertEqual(self.sleep.call_args_list, [call(2), call(5)])
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_rollover_after_last_page_restarts_at_new_index(self):
        old = index(OLD)
        fresh = index()
        self.fetch.side_effect = [old, page(OLD), fresh, fresh, page(), fresh]
        history.record(self.folder, LEAGUE)
        self.sleep.assert_called_once_with(2)
        daily = json.loads((self.folder / "history.json").read_text())
        self.assertEqual(daily["2026-12-05"]["time"], NEW)

    def test_reject_foreign_page_and_duplicate_ids(self):
        for replies in (
            [index(), page(league="am2-hc-trade")],
            [index(files=["page-1.json", "page-2.json"]), page(), page(number=2)],
        ):
            with self.subTest(replies=replies):
                self.fetch.side_effect = replies
                with self.assertRaises(history.SnapshotChanged):
                    history.load_snapshot(LEAGUE)

    def test_rate_limit_is_not_retried(self):
        self.fetch.side_effect = HTTPError(
            "https://example.test/market", 429, "rate limit", {}, None
        )
        with self.assertRaises(HTTPError):
            history.read_snapshot(LEAGUE)
        self.sleep.assert_not_called()

    def test_empty_snapshot_archives_and_stale_index_cannot_replace_it(self):
        fresh = index(files=[])
        self.fetch.side_effect = [fresh, fresh]
        history.record(self.folder, LEAGUE)
        file = self.folder / "history.json"
        previous = file.read_bytes()
        self.assertEqual(json.loads(previous)["2026-12-05"]["rows"], [])
        stale = index(OLD)
        self.fetch.side_effect = [stale, page(OLD), stale]
        history.record(self.folder, LEAGUE)
        self.assertEqual(file.read_bytes(), previous)

    def test_scheduled_rollover_logs_generations_without_publishing_or_retrying(self):
        started = dt.datetime.fromisoformat(NEW)
        initial = index(OLD, files=[])
        self.fetch.side_effect = [initial, initial]
        history.record(self.folder, LEAGUE)
        preserved = {p: p.read_bytes() for p in self.folder.rglob("*") if p.is_file()}
        for i, (page_time, normalized_time) in enumerate(
            (
                ("2026-12-05T07:30:00+02:00", OLD),
                ("2026-12-05T05:40:00Z", "2026-12-05T05:40:00+00:00"),
            )
        ):
            with self.subTest(page_time=page_time):
                self.fetch.reset_mock()
                self.fetch.side_effect = [
                    index(),
                    page(page_time, key="listing-secret-fixture"),
                ]
                log = StringIO()
                attempt = started + dt.timedelta(minutes=5 * i)
                with redirect_stderr(log):
                    result = history.collect_scheduled(self.folder, LEAGUE, attempt)
                self.assertEqual(result, history.SOURCE_TEMP_FAILURE)
                self.assertEqual(
                    self.fetch.call_args_list,
                    [
                        call(f"market/{LEAGUE}/index.json"),
                        call(f"market/{LEAGUE}/page-1.json"),
                    ],
                )
                self.assertEqual(
                    log.getvalue().splitlines(),
                    [
                        (
                            f"{LEAGUE}: market generation mismatch "
                            f"(page=page-1.json, index_at={NEW}, page_at={normalized_time})"
                        ),
                        f"{LEAGUE}: market read rejected (SnapshotRollover)",
                    ],
                )
                state = json.loads((self.folder / history.STATE_FILE).read_bytes())
                self.assertEqual(
                    state["notBefore"], (attempt + dt.timedelta(minutes=5)).isoformat()
                )
                self.assertEqual(
                    {
                        p: p.read_bytes()
                        for p in self.folder.rglob("*")
                        if p.is_file() and p.name != history.STATE_FILE
                    },
                    preserved,
                )
        self.sleep.assert_not_called()

    def test_scheduled_probe_skips_next_attempt_and_unchanged_generation(self):
        started = dt.datetime.fromisoformat(NEW)
        self.fetch.side_effect = [index(), page()]
        self.assertEqual(history.collect_scheduled(self.folder, LEAGUE, started), 0)
        self.assertEqual(self.fetch.call_count, 2)
        original = (self.folder / "history.json").read_bytes()
        self.fetch.reset_mock()
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, started + dt.timedelta(minutes=4, seconds=59)
            ),
            0,
        )
        self.fetch.assert_not_called()
        self.fetch.side_effect = [index()]
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, started + dt.timedelta(minutes=5)
            ),
            0,
        )
        self.fetch.assert_called_once_with(f"market/{LEAGUE}/index.json")
        self.assertEqual((self.folder / "history.json").read_bytes(), original)
        self.assertEqual(
            json.loads((self.folder / history.STATE_FILE).read_bytes())["status"],
            "unchanged",
        )

    def test_recovery_waits_for_a_missed_attempt_and_keeps_unchanged_quotes(self):
        started = dt.datetime.fromisoformat(NEW)
        self.fetch.side_effect = [index(), page()]
        self.assertEqual(history.collect_scheduled(self.folder, LEAGUE, started), 0)
        files = {
            path: path.read_bytes() for path in self.folder.rglob("*") if path.is_file()
        }

        self.fetch.reset_mock()
        self.assertEqual(
            history.collect_scheduled(
                self.folder,
                LEAGUE,
                started + dt.timedelta(minutes=14, seconds=59),
                recovery=True,
            ),
            0,
        )
        self.fetch.assert_not_called()
        self.assertEqual({path: path.read_bytes() for path in files}, files)

        self.fetch.side_effect = [index()]
        self.assertEqual(
            history.collect_scheduled(
                self.folder,
                LEAGUE,
                started + dt.timedelta(minutes=15),
                recovery=True,
            ),
            0,
        )
        self.fetch.assert_called_once_with(f"market/{LEAGUE}/index.json")
        self.assertEqual(
            (self.folder / "history.json").read_bytes(),
            files[self.folder / "history.json"],
        )
        self.assertEqual(
            json.loads((self.folder / history.STATE_FILE).read_bytes())["status"],
            "unchanged",
        )

    def test_429_cooldown_survives_next_job_and_preserves_every_quote_file(self):
        started = dt.datetime.fromisoformat(NEW)
        received = started + dt.timedelta(seconds=25)
        retry_at = received + dt.timedelta(minutes=20)
        initial = index(OLD, files=[])
        self.fetch.side_effect = [initial, initial]
        history.record(self.folder, LEAGUE)
        before = {p: p.read_bytes() for p in self.folder.rglob("*") if p.is_file()}
        self.fetch.side_effect = HTTPError(
            "https://example.test/market",
            429,
            "rate limit",
            {"Retry-After": "1200"},
            None,
        )
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, started, clock=lambda: received
            ),
            history.SOURCE_TEMP_FAILURE,
        )
        self.assertEqual({p: p.read_bytes() for p in before}, before)
        state = json.loads((self.folder / history.STATE_FILE).read_bytes())
        self.assertEqual(state["notBefore"], retry_at.isoformat())
        self.sleep.assert_not_called()
        self.fetch.reset_mock()
        for recovery in (False, True):
            with self.subTest(recovery=recovery):
                self.assertEqual(
                    history.collect_scheduled(
                        self.folder,
                        LEAGUE,
                        retry_at - dt.timedelta(seconds=1),
                        recovery=recovery,
                    ),
                    0,
                )
                self.fetch.assert_not_called()
        self.fetch.side_effect = [index(files=[])]
        self.assertEqual(
            history.collect_scheduled(self.folder, LEAGUE, retry_at, recovery=True),
            0,
        )
        self.fetch.assert_called_once_with(f"market/{LEAGUE}/index.json")
        self.assertEqual(
            json.loads((self.folder / "history.json").read_bytes())["2026-12-05"][
                "time"
            ],
            NEW,
        )

    def test_invalid_listing_id_uses_scheduled_cooldown_without_publishing(self):
        started = dt.datetime.fromisoformat(NEW)
        eligible = started + dt.timedelta(minutes=5)
        for label, bad_id in (
            ("missing", None),
            ("null", None),
            ("array", []),
            ("object", {}),
            ("blank", " "),
            ("boolean", True),
        ):
            with self.subTest(id=label):
                root = self.folder / label
                state_file = root / history.STATE_FILE
                self.fetch.side_effect = [index(OLD), page(OLD)]
                self.assertEqual(
                    history.collect_scheduled(
                        root, LEAGUE, dt.datetime.fromisoformat(OLD)
                    ),
                    0,
                )
                saved = {
                    p: p.read_bytes()
                    for p in root.rglob("*")
                    if p.is_file() and p != state_file
                }
                bad = page(key=bad_id)
                if label == "missing":
                    del bad["listings"][0]["id"]
                self.fetch.reset_mock()
                self.fetch.side_effect = [index(), bad]
                self.assertEqual(
                    history.collect_scheduled(root, LEAGUE, started),
                    history.SOURCE_TEMP_FAILURE,
                )
                self.assertEqual(self.fetch.call_count, 2)
                self.assertEqual(
                    {
                        p: p.read_bytes()
                        for p in root.rglob("*")
                        if p.is_file() and p != state_file
                    },
                    saved,
                )
                state = json.loads(state_file.read_bytes())
                self.assertEqual(state["status"], "source-read-failed")
                self.assertEqual(state["notBefore"], eligible.isoformat())
                self.fetch.reset_mock()
                self.assertEqual(
                    history.collect_scheduled(
                        root, LEAGUE, eligible - dt.timedelta(seconds=1)
                    ),
                    0,
                )
                self.fetch.assert_not_called()
        self.sleep.assert_not_called()

    def test_later_page_retry_after_survives_an_earlier_page_timeout(self):
        self.assert_later_page_retry_after_survives_earlier_failure(
            TimeoutError("page 1")
        )

    def test_later_page_retry_after_survives_an_earlier_missing_listing_id(self):
        bad = page()
        del bad["listings"][0]["id"]
        self.assert_later_page_retry_after_survives_earlier_failure(bad)

    def assert_later_page_retry_after_survives_earlier_failure(self, failure):
        started = dt.datetime.fromisoformat(NEW)
        received = started + dt.timedelta(seconds=25)
        retry_at = received + dt.timedelta(seconds=1200)
        hc_league = "am2-hc-trade"
        sc, hc = self.folder / "sc", self.folder / "hc"
        initial = index(OLD, files=[])
        ancient = dt.datetime.fromisoformat(OLD)
        self.fetch.side_effect = [initial, dict(initial, league=hc_league)]
        self.assertEqual(history.collect_scheduled(sc, LEAGUE, ancient), 0)
        self.assertEqual(history.collect_scheduled(hc, hc_league, ancient), 0)
        before = {
            p: p.read_bytes()
            for p in self.folder.rglob("*")
            if p.is_file() and p != sc / history.STATE_FILE
        }

        later_page_failed = Event()

        def fetch(path):
            if path.endswith("/index.json"):
                return index(files=["page-1.json", "page-2.json"])
            if path.endswith("/page-2.json"):
                later_page_failed.set()
                raise HTTPError(
                    "https://example.test/market",
                    429,
                    "rate limit",
                    {"Retry-After": "1200"},
                    None,
                )
            if path.endswith("/page-1.json"):
                self.assertTrue(later_page_failed.wait(timeout=3))
                if isinstance(failure, Exception):
                    raise failure
                return failure
            raise AssertionError(path)

        self.fetch.reset_mock()
        self.fetch.side_effect = fetch
        self.assertEqual(
            history.collect_scheduled(sc, LEAGUE, started, clock=lambda: received),
            history.SOURCE_TEMP_FAILURE,
        )
        self.assertEqual(self.fetch.call_count, 3)
        self.assertEqual({p: p.read_bytes() for p in before}, before)
        state = json.loads((sc / history.STATE_FILE).read_bytes())
        self.assertEqual(state["notBefore"], retry_at.isoformat())
        self.fetch.reset_mock()
        for recovery in (False, True):
            with self.subTest(recovery=recovery):
                self.assertEqual(
                    history.collect_scheduled(
                        sc,
                        LEAGUE,
                        retry_at - dt.timedelta(seconds=1),
                        recovery=recovery,
                    ),
                    0,
                )
                self.fetch.assert_not_called()
        self.sleep.assert_not_called()

    def test_recovery_retries_failed_read_after_the_five_minute_floor(self):
        started = dt.datetime.fromisoformat(NEW)
        self.fetch.side_effect = [index(OLD), page(OLD)]
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, dt.datetime.fromisoformat(OLD)
            ),
            0,
        )
        saved = (self.folder / "history.json").read_bytes()
        self.fetch.side_effect = [index(), page(OLD)]
        self.assertEqual(
            history.collect_scheduled(self.folder, LEAGUE, started),
            history.SOURCE_TEMP_FAILURE,
        )
        self.assertEqual((self.folder / "history.json").read_bytes(), saved)
        self.fetch.reset_mock()
        self.assertEqual(
            history.collect_scheduled(
                self.folder,
                LEAGUE,
                started + dt.timedelta(minutes=4, seconds=59),
                recovery=True,
            ),
            0,
        )
        self.fetch.assert_not_called()

        self.fetch.side_effect = [index(), page()]
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, started + dt.timedelta(minutes=5), recovery=True
            ),
            0,
        )
        self.assertEqual(
            self.fetch.call_args_list,
            [call(f"market/{LEAGUE}/index.json"), call(f"market/{LEAGUE}/page-1.json")],
        )
        daily = json.loads((self.folder / "history.json").read_bytes())
        self.assertEqual(daily["2026-12-05"]["time"], NEW)
        self.sleep.assert_not_called()

    def test_scheduled_timeout_logs_only_fixed_fetch_stage(self):
        started = dt.datetime.fromisoformat(NEW)
        eligible = started + dt.timedelta(minutes=5)
        for stage, replies, filenames in (
            ("index", [], ["index.json"]),
            ("page-1", [index()], ["index.json", "page-1.json"]),
        ):
            with self.subTest(stage=stage):
                root = self.folder / stage
                self.fetch.side_effect = [index(OLD), page(OLD), index(OLD)]
                history.record(root, LEAGUE)
                saved = {p: p.read_bytes() for p in root.rglob("*") if p.is_file()}
                self.fetch.reset_mock()
                self.fetch.side_effect = [
                    *replies,
                    TimeoutError("private response detail"),
                ]
                log = StringIO()
                with redirect_stderr(log):
                    self.assertEqual(
                        history.collect_scheduled(root, LEAGUE, started),
                        history.SOURCE_TEMP_FAILURE,
                    )
                self.assertRegex(
                    log.getvalue(),
                    rf"stage={stage}, elapsed=\d+\.\d{{2}}s, error=TimeoutError",
                )
                self.assertNotIn("private response detail", log.getvalue())
                self.assertEqual(
                    self.fetch.call_args_list,
                    [call(f"market/{LEAGUE}/{name}") for name in filenames],
                )
                state_file = root / history.STATE_FILE
                self.assertEqual(
                    {
                        p: p.read_bytes()
                        for p in root.rglob("*")
                        if p.is_file() and p != state_file
                    },
                    saved,
                )
                state = json.loads(state_file.read_bytes())
                self.assertEqual(state["status"], "source-read-failed")
                self.assertEqual(state["notBefore"], eligible.isoformat())
                self.fetch.reset_mock()
                self.assertEqual(
                    history.collect_scheduled(
                        root, LEAGUE, eligible - dt.timedelta(seconds=1)
                    ),
                    0,
                )
                self.fetch.assert_not_called()

    def test_body_reset_preserves_quotes_and_persists_retry_floor(self):
        class ResetBody(BytesIO):
            def read(self, size=-1):
                raise ConnectionResetError(104, "Connection reset by peer")

        def response(data):
            body = BytesIO(json.dumps(data).encode())
            body.headers = {}
            return body

        started = dt.datetime.fromisoformat(NEW)
        eligible = started + dt.timedelta(minutes=5)
        self.fetch.side_effect = [index(OLD), page(OLD), index(OLD)]
        history.record(self.folder, LEAGUE)
        saved = {p: p.read_bytes() for p in self.folder.rglob("*") if p.is_file()}
        self.fetch.side_effect = fetch_transport
        with patch.object(
            history, "urlopen", side_effect=[response(index()), ResetBody()]
        ) as transport:
            self.assertEqual(
                history.collect_scheduled(self.folder, LEAGUE, started), 75
            )
            self.assertEqual(transport.call_count, 2)
        state_path = self.folder / history.STATE_FILE
        self.assertEqual(
            {
                p: p.read_bytes()
                for p in self.folder.rglob("*")
                if p.is_file() and p != state_path
            },
            saved,
        )
        self.assertEqual(
            json.loads(state_path.read_bytes()),
            {
                "schema": 1,
                "league": LEAGUE,
                "status": "source-read-failed",
                "attemptAt": started.isoformat(),
                "notBefore": eligible.isoformat(),
            },
        )

        self.fetch.reset_mock()
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, eligible - dt.timedelta(seconds=1), recovery=True
            ),
            0,
        )
        self.fetch.assert_not_called()
        self.fetch.side_effect = [index(), page()]
        self.assertEqual(
            history.collect_scheduled(self.folder, LEAGUE, eligible, recovery=True), 0
        )
        self.assertEqual(self.fetch.call_count, 2)
        self.assertEqual(json.loads(state_path.read_bytes())["status"], "published")
        daily = json.loads((self.folder / "history.json").read_bytes())
        self.assertEqual(daily["2026-12-05"]["time"], NEW)
        self.sleep.assert_not_called()

    def test_interactive_body_reset_restarts_at_the_index(self):
        self.fetch.side_effect = [
            index(),
            ConnectionResetError(104, "reset"),
            index(),
            page(),
            index(),
        ]
        history.record(self.folder, LEAGUE)
        self.sleep.assert_called_once_with(2)
        self.assertEqual(self.fetch.call_args_list[0], self.fetch.call_args_list[2])
        daily = json.loads((self.folder / "history.json").read_bytes())
        self.assertEqual(daily["2026-12-05"]["time"], NEW)

    def test_scheduled_rollover_records_failure_only_and_never_retries_in_the_slot(
        self,
    ):
        self.fetch.side_effect = [index(), page(OLD)]
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, dt.datetime.fromisoformat(NEW)
            ),
            history.SOURCE_TEMP_FAILURE,
        )
        self.assertEqual(
            list(self.folder.iterdir()), [self.folder / history.STATE_FILE]
        )
        self.assertEqual(self.fetch.call_count, 2)
        self.sleep.assert_not_called()

    def test_retry_after_date_is_respected_and_malformed_policy_falls_back(self):
        started = dt.datetime.fromisoformat(NEW)
        until = started + dt.timedelta(minutes=35)
        date_error = HTTPError(
            "https://example.test/market",
            503,
            "busy",
            {"Retry-After": format_datetime(until)},
            None,
        )
        self.assertEqual(
            history.retry_not_before(
                date_error, started, started + dt.timedelta(seconds=25)
            ),
            until,
        )
        bad = HTTPError(
            "https://example.test/market",
            429,
            "busy",
            {"Retry-After": "bad date"},
            None,
        )
        self.assertEqual(
            history.retry_not_before(bad, started, started + dt.timedelta(seconds=25)),
            started + dt.timedelta(minutes=15),
        )

    def test_short_retry_after_never_reduces_the_request_start_floor(self):
        started = dt.datetime.fromisoformat(NEW)
        received = started + dt.timedelta(seconds=25)
        error = HTTPError(
            "https://example.test/market", 503, "busy", {"Retry-After": "5"}, None
        )
        self.assertEqual(
            history.retry_not_before(error, started, received),
            started + dt.timedelta(minutes=5),
        )

    def test_scheduled_future_index_cannot_advance_history(self):
        self.fetch.side_effect = [index("2099-12-05T05:35:00+00:00")]
        self.assertEqual(
            history.collect_scheduled(
                self.folder, LEAGUE, dt.datetime.fromisoformat(NEW)
            ),
            history.SOURCE_TEMP_FAILURE,
        )
        self.assertFalse((self.folder / "history.json").exists())
        self.fetch.assert_called_once_with(f"market/{LEAGUE}/index.json")

    def test_transport_reads_all_supported_http_encodings(self):
        raw = json.dumps(index()).encode()
        for encoding, body in (
            ("identity", raw),
            ("gzip", gzip.compress(raw)),
            ("br", brotli.compress(raw)),
        ):
            with self.subTest(encoding=encoding):
                response = BytesIO(body)
                response.headers = {"Content-Encoding": encoding}
                with patch.object(history, "urlopen", return_value=response) as urlopen:
                    self.assertEqual(
                        fetch_transport(f"market/{LEAGUE}/index.json"), index()
                    )
                request = urlopen.call_args.args[0]
                self.assertEqual(request.get_header("Accept-encoding"), "gzip, br")

    def test_transport_rejects_truncated_brotli(self):
        response = BytesIO(brotli.compress(json.dumps(index()).encode())[:-1])
        response.headers = {"Content-Encoding": "br"}
        with (
            patch.object(history, "urlopen", return_value=response),
            self.assertRaises((brotli.error, EOFError)),
        ):
            fetch_transport(f"market/{LEAGUE}/index.json")


if __name__ == "__main__":
    unittest.main()
