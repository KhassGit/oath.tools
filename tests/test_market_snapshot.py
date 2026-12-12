import ctypes
import gzip
import json
import queue
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))
import market_transport
import pricecheck as p
import service

LEAGUE = "am2-sc-trade"
STARTED = "2026-12-01T10:00:00Z"
OLD = "2026-12-05T05:30:00Z"
NEW = "2026-12-05T05:35:00Z"
PREFIX = f"market/{LEAGUE}/"


def listing(key):
    return {
        "id": key,
        "base": "prismatic_ring",
        "item": {},
        "rarity": "Magic",
        "seller": "fixture",
        "item_level": 70,
        "price_gold": 0,
        "price_resources": {"gloomsilver": 1},
    }


def response(league=LEAGUE, seen=NEW, number=2, key="listing-b", count=1):
    return {
        "league": league,
        "generated_at": seen,
        "page": number,
        "count": count,
        "listings": [listing(key)],
    }


class MarketSnapshots(unittest.TestCase):
    def setUp(self):
        cache = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(p, "CACHE", Path(cache)))
        self.enterContext(patch.object(p, "CACHE_FILE", f"market-{LEAGUE}.gz"))
        self.enterContext(patch.object(p, "MARKET_LEAGUE", LEAGUE))
        self.path = p.CACHE / p.CACHE_FILE
        self.responses = {
            "leagues.json": {
                "leagues": [{"id": LEAGUE, "starts_at": STARTED, "trade": True}]
            },
            PREFIX + "index.json": {
                "league": LEAGUE,
                "generated_at": NEW,
                "capped": False,
                "total": 2,
                "files": ["page-1.json", "page-2.json"],
            },
            PREFIX + "page-1.json": response(
                seen="2026-12-05T08:35:00+03:00", number=1, key="listing-a"
            ),
            PREFIX + "page-2.json": response(),
        }
        self.api = self.enterContext(
            patch.object(p, "get", side_effect=self.responses.__getitem__)
        )

    def save(self, data):
        self.path.write_bytes(gzip.compress(json.dumps(data).encode()))

    def test_completed_same_generation_pages_round_trip_to_disk(self):
        result, origin = p.download([])
        self.assertEqual(origin, "live")
        self.assertEqual(result, p.read_cache())
        self.assertEqual([row[9][0] for row in result[1]], ["listing-a", "listing-b"])
        self.assertEqual((result[0], result[3]), (NEW, LEAGUE))

    def test_mixed_pages_with_same_total_cannot_replace_the_last_good_snapshot(self):
        old = [OLD, [p.compact(listing("old"))], False, LEAGUE, STARTED]
        self.save(old)
        for corrupt in (
            response(seen=OLD),
            response(league="am1-sc-trade"),
            response(number=1),
            response(count=0),
            response(key="listing-a"),
        ):
            with self.subTest(page=corrupt):
                self.responses[PREFIX + "page-2.json"] = corrupt
                with self.assertRaises(ValueError):
                    p.download(old)
                self.assertEqual(p.read_cache(), old)

    def test_transient_bad_bytes_retry_only_that_page_and_publish_complete_data(self):
        failed = False

        def once(path):
            nonlocal failed
            if path == PREFIX + "page-2.json" and not failed:
                failed = True
                raise UnicodeDecodeError("utf-8", b"\x83", 0, 1, "bad fixture")
            return self.responses[path]

        self.api.side_effect = once
        with patch.object(market_transport.time, "sleep") as pause:
            result, origin = p.download([])
        self.assertEqual(origin, "live")
        pause.assert_called_once_with(2)
        paths = [call.args[0] for call in self.api.call_args_list]
        self.assertEqual(paths.count(PREFIX + "index.json"), 1)
        self.assertEqual(paths.count(PREFIX + "page-1.json"), 1)
        self.assertEqual(paths.count(PREFIX + "page-2.json"), 2)
        self.assertEqual(p.read_cache(), result)

    def test_disk_failure_does_not_discard_live_market_data(self):
        with patch.object(p, "save_cache", side_effect=PermissionError):
            result, origin = p.download([])
        self.assertEqual((len(result[1]), origin), (2, "live"))
        self.assertFalse(self.path.exists())

    def test_a_stale_index_cannot_replace_a_newer_same_league_cache(self):
        current = [NEW, [], False, LEAGUE, STARTED]
        self.save(current)
        self.responses[PREFIX + "index.json"]["generated_at"] = OLD
        self.assertEqual(p.download(current), (current, "cached"))
        self.assertEqual(self.api.call_count, 2)

    def test_scanner_reports_snapshot_provenance_without_changing_the_quote_time(self):
        old = [OLD, [p.compact(listing("old"))], False, LEAGUE, STARTED]
        self.save(old)
        snapshots = []
        refresh_states = []
        events = queue.Queue()
        get_event = events.get

        def deliver(kind, **fields):
            if kind == "market-refresh-state":
                refresh_states.append(fields["failed"])
            if kind == "catalog":
                self.assertEqual(
                    fields["lootQuotes"]["snapshotOrigin"], fields["snapshotOrigin"]
                )
                self.assertIs(fields["lootQuotes"]["capped"], fields["capped"])
                snapshots.append(
                    (fields["snapshotOrigin"], fields["date"], fields["count"])
                )

        def refresh():
            service.refresh()
            return get_event(timeout=0)

        def disconnected():
            with patch.object(p, "get", side_effect=OSError("offline fixture")):
                return refresh()

        def rollover():
            self.responses[PREFIX + "index.json"].update(
                generated_at=NEW, total=0, files=[]
            )
            return refresh()

        self.responses[PREFIX + "index.json"].update(
            generated_at=OLD, total=1, files=["page-1.json"]
        )
        with (
            patch.object(service, "market", p.read_cache()),
            patch.object(service, "market_origin", "cached"),
            patch.object(service, "next_market_check", 301),
            patch.object(service, "stop", Mock()),
            patch.object(service.time, "monotonic", return_value=1),
            patch.object(service, "threading", Mock()),
            patch.object(ctypes, "windll", create=True),
            patch.object(p, "foreground_game", return_value=False),
            patch.object(service, "emit", side_effect=deliver),
            patch.object(service, "queue_in", events),
            patch.object(
                events,
                "get",
                side_effect=lambda **_: next(sequence)(),
            ),
        ):
            sequence = iter(
                [disconnected, refresh, disconnected, rollover, lambda: ("exit", None)]
            )
            service.main()
        self.assertEqual(
            snapshots,
            [
                ("cached", OLD, 1),
                ("live", OLD, 1),
                ("cached", OLD, 1),
                ("live", NEW, 0),
            ],
        )
        self.assertEqual(p.read_cache()[1], [])
        self.assertEqual(refresh_states, [True, False, True, False])

    def test_hotkey_recovers_after_lost_capture_reply(self):
        events = queue.Queue()
        now = 0.0
        requests = []
        scanned = []

        def start_thread(*, target, args=(), daemon):
            if target == p.hotkeys:
                # The previous scanner accepted every press directly into the queue.
                requests.append(
                    args[2] if len(args) == 3 else lambda: events.put(("capture", None))
                )
                requests[0]()
            return Mock()

        prepared = []

        def deliver(kind, **data):
            if kind != "prepare-capture":
                return
            prepared.append(data["id"])
            if len(prepared) == 2:
                for token in prepared:
                    events.put(("command", {"type": "capture-ready", "id": token}))

        def next_event(**kwargs):
            nonlocal now
            try:
                return events.get_nowait()
            except queue.Empty:
                if now == 0:
                    now = 2.0
                    raise
                if now == 2:
                    now = 2.1
                    requests[0]()
                    return events.get_nowait()
                return "exit", None

        def scan():
            scanned.append(True)
            for _ in range(10):
                requests[0]()

        with (
            patch.object(service, "queue_in", Mock(put=events.put, get=next_event)),
            patch.object(service, "stop", Mock()),
            patch.object(service, "threading", Mock(Thread=start_thread)),
            patch.object(service, "load_catalog"),
            patch.object(service, "capture", side_effect=scan),
            patch.object(service, "emit", side_effect=deliver),
            patch.object(service.time, "monotonic", side_effect=lambda: now),
            patch.object(ctypes, "windll", create=True),
            patch.object(p, "MARKET_LEAGUE", "offline"),
            patch.object(p, "foreground_game", return_value=False),
            patch.object(sys, "argv", ["service.py"]),
        ):
            service.main()
        self.assertEqual(len(prepared), 2)
        self.assertNotEqual(*prepared)
        self.assertEqual(scanned, [True])

    def test_focus_timeout_aborts_the_copy_when_handoff_does_not_finish(self):
        with (
            patch.object(service, "wait_for_game_focus", return_value=False) as wait,
            patch.object(service, "capture") as scan,
        ):
            service.capture_ready(True)
        wait.assert_called_once_with(p.foreground_game)
        scan.assert_called_once_with(focus_timed_out=True)

    def test_hotkey_uses_only_identity_when_the_installed_catalog_changes(self):
        import catalog
        import clipboard_item

        parsed = ("prismatic_ring", "", "Magic", "Fixture", [], [], "clipboard")
        with (
            patch.object(p.user, "GetCursorPos"),
            patch.object(p, "foreground_game", return_value=True),
            patch.object(catalog, "CATALOG_MODE", "installed"),
            patch.object(catalog, "catalog_is_current", return_value=False),
            patch.object(clipboard_item, "fresh_text", return_value="fixture"),
            patch.object(clipboard_item, "parse_item", return_value=parsed),
            patch.object(service, "market", ["", [], False]),
            patch.object(service, "emit") as emit,
            patch.object(
                service, "tier_ranges", return_value=["?T1", "5–10"]
            ) as ranges,
            patch.object(p, "detected_rolls", return_value={"Fixture modifier": ["8"]}),
        ):
            service.capture()
        self.assertEqual(emit.call_args.args, ("item",))
        self.assertTrue(emit.call_args.kwargs["identityOnly"])
        self.assertTrue(emit.call_args.kwargs["catalogStale"])
        self.assertEqual(emit.call_args.kwargs["base"], "prismatic_ring")
        self.assertEqual(emit.call_args.kwargs["tiers"], {})
        ranges.assert_not_called()

    def test_service_replaces_all_live_lookup_tables_and_invalidates_cached_templates(
        self,
    ):
        imports = (p.BASE, p.UNIQUE, p.LABEL)
        base = {"fixture": "Fresh item"}
        unique = {"fixture": ["Fresh item", "fixture", []]}
        label = {"fixture": "+{n}|plural(one=charge,other=charges)"}
        reloader = Mock()
        reloader.poll.side_effect = [None, (base, unique, label)]
        before = p.catalog_word_pairs()
        snapshots = [table.copy() for table in imports]
        try:
            with (
                patch.object(service, "current", None),
                patch.object(service, "load_catalog") as emit_catalog,
            ):
                service.update_item_catalog(reloader, 2, True)
                emit_catalog.assert_not_called()
                self.assertIs(p.catalog_word_pairs(), before)
                service.update_item_catalog(reloader, 3, False)
            emit_catalog.assert_called_once_with()
            reloader.poll.assert_called_with(3, can_replace=True)
            self.assertEqual(imports, (base, unique, label))
            self.assertIsNot(p.catalog_word_pairs(), before)
            self.assertIn("+charges", p.PLURAL_TEMPLATES)
        finally:
            for live, saved in zip(imports, snapshots):
                live.clear()
                live.update(saved)
            p.refresh_catalog_caches()

    def test_help_recovery_match_is_exact_and_rejects_an_incompatible_base(self):
        import catalog

        with (
            patch.object(catalog, "BASE_TAGS", {"coat": {"Chest"}, "idol": {"Idol"}}),
            patch.object(
                p,
                "AFFIX_DEFS",
                {"fixture": {"BaseTags": ["Chest"], "ExcludeTags": []}},
            ),
            patch.object(p, "LABEL", {"fixture": "+X to maximum Life"}),
        ):
            self.assertTrue(p.matches_catalog_affix("coat", "+40 to maximum Life"))
            self.assertFalse(p.matches_catalog_affix("idol", "+40 to maximum Life"))
            self.assertFalse(
                p.matches_catalog_affix("coat", "Help: +40 to maximum Life")
            )
            self.assertFalse(
                p.matches_catalog_affix("coat", "+40 to maximum Life in an example")
            )

    def test_rare_armour_keeps_explicit_local_energy_shield_mods(self):
        import catalog
        from clipboard_item import parse_item

        base = "silk_chest_7"
        export = (
            Path(__file__).resolve().parents[1]
            / "scripts/fixtures/astral-robe-local-defence-replay.txt"
        ).read_text(encoding="utf-8")
        expected = [
            "117% increased Energy Shield",
            "+128 to maximum Life",
            "+78 to maximum Energy Shield (this item only)",
            "+35% to Fire Resistance",
            "+29% to Lightning Resistance",
            "+28% to Poison Resistance",
        ]
        labels = {
            "mana": "+X to maximum Mana",
            "defence_inc": "X% increased Defences",
            "es_local": "+X to maximum Energy Shield",
            "life_large": "+X to maximum Life",
            "fire_res": "+X% to Fire Resistance",
            "lightning_res": "+X% to Lightning Resistance",
            "poison_res": "+X% to Poison Resistance",
        }
        defs = {key: {"BaseTags": ["Chest"]} for key in labels}
        defs["defence_inc"] = {"BaseTags": ["Defences", "Shield"]}
        defs["es_local"] = {
            "BaseTags": ["EnergyShield"],
            "ExcludeTags": ["Helm", "Gloves", "Boots", "Shield", "Tome"],
        }
        slots = {base: ["Chest", ["EnergyShield"]], "helm": ["Helm", ["EnergyShield"]]}
        tags = {
            base: {"Chest", "EnergyShield", "Defences"},
            "helm": {"Helm", "EnergyShield", "Defences"},
        }
        with (
            patch.object(catalog, "BASE_TAGS", tags),
            patch.object(catalog, "BASE_FILTERS", slots),
            patch.object(service, "BASE_FILTERS", slots),
            patch.object(p, "AFFIX_DEFS", defs),
            patch.object(p, "LABEL", labels),
        ):

            def replay(text):
                diagnostics = {}
                result = parse_item(
                    text,
                    {base: "Astral Robe"},
                    {},
                    {},
                    slots,
                    diagnostics=diagnostics,
                    matches_affix=p.matches_catalog_affix,
                )
                return result, diagnostics

            result, diagnostics = replay(export)
            self.assertEqual(result[:3], (base, "", "Rare"))
            self.assertEqual(result[4:6], (expected, ["+36 to maximum Mana"]))
            self.assertFalse(diagnostics.get("identity_only"))
            self.assertFalse(p.matches_catalog_affix("helm", expected[2]))
            self.assertFalse(
                p.matches_catalog_affix(base, "117% increased Evasion Rating")
            )
            self.assertFalse(p.matches_catalog_affix(base, "Help: " + expected[0]))
            with (
                patch.object(service, "market", ["", [], False]),
                patch.object(service, "modifier_catalog_stale", return_value=False),
                patch.object(service, "emit") as emit,
            ):
                service.item(*result)
            payload = emit.call_args.kwargs
            self.assertEqual(payload["implicit"], ["+36 to maximum Mana"])
            self.assertFalse(payload["identityOnly"])
            self.assertEqual(
                payload["rolls"],
                {
                    "X% increased Energy Shield": ["117"],
                    "+X to maximum Life": ["128"],
                    "+X to maximum Energy Shield": ["78"],
                    "+X% to Fire Resistance": ["35"],
                    "+X% to Lightning Resistance": ["29"],
                    "+X% to Poison Resistance": ["28"],
                },
            )
            self.assertEqual(
                payload["mods"]["+X to maximum Energy Shield"], ["es_local"]
            )

            # Unknown help is still not promoted into an automatic filter.
            unknown = export + "\n--------\nUnexpected game help\n+99 to maximum Life\n"
            result, diagnostics = replay(unknown)
            self.assertTrue(diagnostics["identity_only"])
            self.assertNotIn("+99 to maximum Life", result[4])

    def test_patch_during_price_calculation_discards_inferred_tiers_keeps_roll(self):
        with (
            patch.object(service, "market", ["", [], False]),
            patch.object(service, "modifier_catalog_stale", side_effect=[False, True]),
            patch.object(service, "emit") as emit,
            patch.object(service, "tier_ranges", return_value=["?T1", "5-10"]),
            patch.object(p, "detected_rolls", return_value={"Fixture modifier": ["8"]}),
        ):
            service.item("prismatic_ring", "", "Magic", "Fixture", [], [], "clipboard")
        data = emit.call_args.kwargs
        self.assertTrue(data["catalogStale"])
        self.assertTrue(data["identityOnly"])
        self.assertEqual(data["tiers"], {})
        self.assertEqual(data["rolls"], {"Fixture modifier": ["8"]})

    def test_growth_source_is_optional_and_never_rescales_the_market_roll(self):
        offer = listing("grown-life")
        offer.update(base="silk_helm_4", rarity="Rare", slot="Helm")
        offer["item"] = {
            "affixes": [
                {
                    "affixId": "riven95_life",
                    "value": 307,
                    "tier": 0,
                    "rivenGrowNG": 2.5199999809265137,
                }
            ]
        }
        row = p.compact(offer)
        self.assertEqual(row[3]["riven95_life"], [307, 0])
        self.assertEqual(row[9][2][0], ["riven95_life", 307, 0, 0])
        self.save([NEW, [row], False, LEAGUE, STARTED])
        cached = p.read_cache()[1][0]
        with patch.object(
            service,
            "mod_text",
            side_effect=lambda _, mid, rolls, **kwargs: str(rolls[0]),
        ):
            card = service.listing_card(cached)
            legacy = service.listing_card(cached[:15])
        self.assertEqual(card["mods"][0]["text"], "307")
        self.assertEqual(card["mods"][0]["rank"], "T0")
        self.assertEqual(card["mods"][0]["rivenGrowth"]["estimatedRt"], 76)
        self.assertEqual(card["prices"], offer["price_resources"])
        self.assertEqual(legacy["mods"][0]["text"], "307")
        self.assertNotIn("rivenGrowth", legacy["mods"][0])

    def test_market_lot_hides_stale_templates_and_recovers_after_steam_finishes(self):
        offer = listing("recovery")
        offer["item"] = {
            "affixes": [{"affixId": "fixture_mod", "value": 21, "tier": 0}],
        }
        row = p.compact(offer)
        with (
            patch.object(service, "modifier_catalog_stale", side_effect=[True, False]),
            patch.object(p, "label", return_value="+X to maximum Life") as label,
        ):
            waiting = service.listing_card(row)
            label.assert_not_called()
            recovered = service.listing_card(row)
        self.assertEqual(waiting["mods"][0]["text"], "Modifier description unavailable")
        self.assertEqual(recovered["mods"][0]["text"], "+21 to maximum Life")
        self.assertEqual(waiting["prices"], recovered["prices"])

    def test_listing_time_survives_cache_and_both_lot_payloads(self):
        listed = "2026-12-05T00:45:50.085319+00:00"
        fresh = p.compact({**listing("with-time"), "listed_at": listed})
        legacy = p.compact(listing("old-cache"))[:14]
        naive = p.compact({**listing("naive"), "listed_at": "2026-12-05T00:45:50"})
        self.assertEqual(fresh[14], listed)
        self.assertIsNone(naive[14])
        self.save([NEW, [fresh, legacy], False, LEAGUE, STARTED])
        self.assertEqual(p.read_cache()[1], [fresh, legacy])
        self.assertEqual(service.listing_card(fresh)["listedAt"], listed)
        self.assertIsNone(service.listing_card(legacy)["listedAt"])
        with (
            patch.object(service, "market", p.read_cache()),
            patch.object(service, "current", None),
            patch.object(service, "emit") as emit,
        ):
            service.item("prismatic_ring", "", "Magic", "Fixture", [], [], "clipboard")
        rows = emit.call_args.kwargs["rows"]
        self.assertEqual([row[14] for row in rows], [listed, None])

    def test_previous_market_offers_keep_posted_and_first_missing_times_separate(self):
        listed = "2026-12-05T04:30:22.702356+00:00"
        fresh = p.compact({**listing("with-time"), "listed_at": listed})
        legacy = p.compact(listing("old-cache"))[:14]
        with (
            patch.object(service, "market", [NEW, [], False, LEAGUE, STARTED]),
            patch.object(
                service.recent_market_lots,
                "visible",
                return_value=[(fresh, NEW), (legacy, NEW)],
            ),
            patch.object(service, "emit") as emit,
        ):
            service.listing_details(
                {"base": "prismatic_ring", "uid": "", "rarity": "Magic"}
            )
        previous = emit.call_args.kwargs["previous"]
        self.assertEqual([offer["listedAt"] for offer in previous], [listed, None])
        self.assertEqual([offer["missingAt"] for offer in previous], [NEW, NEW])
        self.assertEqual(emit.call_args.kwargs["listings"], [])

    def test_base_without_rarity_gets_offers_across_rarities_and_currencies(self):
        magic = p.compact(listing("magic"))
        rare_item = {
            **listing("rare"),
            "rarity": "Rare",
            "price_resources": {"rivenstone": 2},
        }
        rare = p.compact(rare_item)
        other = p.compact({**listing("other"), "base": "onyx_amulet"})
        with (
            patch.object(
                service, "market", [NEW, [magic, rare, other], True, LEAGUE, STARTED]
            ),
            patch.object(service, "market_origin", "cached"),
            patch.object(service, "listing_card", side_effect=lambda row: row[9][0]),
            patch.object(service, "emit") as emit,
        ):
            for rarity, ids in (("", ["magic", "rare"]), ("Rare", ["rare"])):
                service.listing_details(
                    {"base": "prismatic_ring", "uid": "", "rarity": rarity}
                )
                self.assertEqual(emit.call_args.kwargs["listings"], ids)
                self.assertTrue(emit.call_args.kwargs["capped"])
                self.assertEqual(emit.call_args.kwargs["snapshotOrigin"], "cached")

    def test_wrong_league_corrupt_and_legacy_caches_do_not_supply_offers(self):
        row = p.compact(listing("old"))
        for bad in (
            [NEW, [row], False, "am1-sc-trade", STARTED],
            [NEW, [row], False],
            [NEW, [row, []], False, LEAGUE, STARTED],
            ["2026-12-05T05:35:00", [row], False, LEAGUE, STARTED],
        ):
            self.save(bad)
            self.assertEqual(p.read_cache(), ["", [], False])


if __name__ == "__main__":
    unittest.main()
