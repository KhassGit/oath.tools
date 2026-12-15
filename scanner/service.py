"""Local IPC for the Electron overlay. stdout contains JSON messages only."""

import base64
import collections
import ctypes
import io
import json
import logging
import pathlib
import queue
import re
import statistics
import subprocess
import sys
import threading
import time
from ctypes import wintypes

if __name__ == "__main__" and sys.argv[1:] == ["--wiki-data"]:
    from wiki_data import installed

    print(json.dumps(installed(), separators=(",", ":")))
    sys.exit(0)

if (
    __name__ == "__main__"
    and len(sys.argv) == 3
    and sys.argv[1] == "--check-pricecheck-bundle"
):
    from bundle_check import verify

    print(json.dumps(verify(sys.argv[2]), separators=(",", ":")))
    sys.exit(0)

import catalog as game_catalog
import hud_drag
import pricecheck as p
from capture_requests import CaptureRequests, wait_for_game_focus
from catalog import (
    AFFIX_DEFS,
    BASE_FILTERS,
    BASE_HINTS,
    BASE_IMPLICITS,
    BASE_NAME_ALIASES,
    BASE_TAGS,
    BASE_TYPES,
    SOCKET_RUNES,
    UNIQUE_FLAVOUR,
    UNIQUE_NAME_ALIASES,
    display_number,
    is_socket_rune,
    item_dir,
    render_mod,
    search_template,
)
from comparison_cards import hovered_item_lines
from currency_quotes import exchange_rates, silver_price
from hud_market import hud_market
from market_transport import next_refresh_at
from recent_market_lots import RecentMarketLots
from report_identity import clipboard_result_with_report_image, report_image_identity
from report_ocr import PreparedReportOcr
from riven_growth import growth_source
from zoom_ocr import enlarged_tooltip_lines

queue_in = queue.Queue()
stop = threading.Event()
market = p.read_cache()
market_origin = "cached" if len(market) >= 5 else None
recent_market_lots = RecentMarketLots()
next_market_check = 0
current = None
last_capture = None


def emit(kind, **data):
    print(
        json.dumps(dict(kind=kind, **data), ensure_ascii=True, separators=(",", ":")),
        flush=True,
    )


def mod_text(uid, mid, values, *, trusted=True):
    template = p.label(uid, mid) if trusted else None
    if not template:
        return "Modifier description unavailable"
    text = render_mod(template, *values)
    return text if text != mid else f"{mid} · {values[0]}"


def affix_rank(mid, tier):
    if mid.startswith("riven95_"):
        return 0
    if not mid.startswith("unique:") and isinstance(tier, int) and tier >= 0:
        return tier + 1
    return None


def listing_ranks(row):
    if len(row) < 10:
        return {}
    return {
        mid: rank
        for mid, _, _, tier in row[9][2]
        if (rank := affix_rank(mid, tier)) is not None
    }


def mod_kind(mid):
    if mid.startswith("unique:"):
        return "Unique"
    return AFFIX_DEFS.get(mid.removeprefix("riven95_"), {}).get("Type") or ""


def listing_card(row):
    listing_id, title, affixes = row[9]
    mods = []
    trusted = not modifier_catalog_stale()
    growth_factors = row[15] if len(row) > 15 and isinstance(row[15], dict) else {}
    for mid, v, v2, tier in affixes:
        number = affix_rank(mid, tier)
        mod = {
            "text": mod_text(row[1], mid, [v, v2], trusted=trusted),
            "kind": mod_kind(mid),
            "origins": row[12].get(mid, []) if len(row) > 12 else [],
            "rank": f"T{number}" if number is not None else "",
        }
        if growth := growth_source(mid, growth_factors.get(mid)):
            mod["rivenGrowth"] = growth
        mods.append(mod)
    for key, values in listing_runes(row).items():
        mods.append(
            {"text": f"{values[0]} × {SOCKET_RUNES[key[5:]]['name']}", "kind": "Rune"}
        )
    return {
        "id": listing_id,
        "sockets": row[10] if len(row) > 10 else None,
        "title": title,
        "mods": mods,
        "prices": row[4],
        "seller": row[5],
        "level": row[6],
        "count": row[7],
        "listedAt": row[14] if len(row) > 14 else None,
    }


def matches_listing_identity(row, identity):
    return (
        row[:2] == identity[:2]
        and (not identity[2] or row[2] == identity[2])
        and len(row) >= 10
    )


def listing_details(selection):
    identity = [selection[k] for k in ("base", "uid", "rarity")]
    listings = [
        listing_card(row)
        for row in market[1]
        if matches_listing_identity(row, identity)
    ]
    previous = [
        {
            "id": row[9][0],
            "title": row[9][1],
            "seller": row[5],
            "prices": row[4],
            "count": row[7],
            "listedAt": row[14] if len(row) > 14 else None,
            "missingAt": missing_at,
        }
        for row, missing_at in recent_market_lots.visible()
        if matches_listing_identity(row, identity)
    ]
    emit(
        "market-lots",
        identity=identity,
        listings=listings,
        previous=previous,
        date=market[0],
        capped=market[2],
        snapshotOrigin=market_origin,
        ready=bool(market[0]) and all(len(row) >= 10 for row in market[1]),
    )


def appraise(selection):
    import statistics

    book = market_rates()
    result = []
    for item in selection["items"][:100]:
        base = str(item.get("base", "")).lower()
        uid = str(item.get("unique") or "").lower()
        forge = item.get("forged")
        known_forge = type(forge) is int and forge in (0, 2)
        affixes = item.get("affixes", [])
        target = {a["id"].lower(): a for a in affixes}
        mods = [
            mod_text(uid, a["id"].lower(), [a.get("value", 0), a.get("value2", 0)])
            for a in affixes
        ]
        prices = []
        offers = []
        for row in market[1]:
            if (
                row[0] != base
                or row[2] != item.get("rarity")
                or not row[4]
                or len(row) < 10
            ):
                continue
            listing_id, title, rolls = row[9]
            actual = {mid: (v, v2, tier) for mid, v, v2, tier in rolls}
            listed_forge = row[13] if len(row) > 13 else None
            same_unique = row[1] == uid
            if (
                uid
                and same_unique
                and known_forge
                and (type(listed_forge) is not int or listed_forge != forge)
            ):
                continue
            same_variant = same_unique and (not uid or known_forge)
            # Unique line numbers are local to their unique definition.
            shared = [
                mid
                for mid in target
                if mid in actual and (same_variant or not mid.startswith("unique:"))
            ]
            near = sum(
                isinstance(actual[mid][2], int)
                and isinstance(target[mid].get("tier"), int)
                and abs(actual[mid][2] - target[mid]["tier"]) <= 1
                for mid in shared
            )
            strict = same_variant and (
                bool(uid)
                or (bool(target) and set(actual) == set(target) and near == len(target))
            )
            cost = silver_price(row[4], row[7], book)
            convertible = cost is not None
            if strict and convertible:
                prices.append(cost)
            rank = (
                not strict,
                not same_variant,
                -len(shared),
                -near,
                len(actual) - len(shared),
                cost if convertible else float("inf"),
                str(listing_id),
            )
            offers.append((rank, row, shared, strict))
        # Use every equally close priced offer, avoiding a bias toward the cheapest displayed rows.
        candidates = [rank for rank, _, _, _ in offers if rank[-2] != float("inf")]
        best = min(candidates)[:-2] if candidates and not prices and not uid else None
        closest = [rank[-2] for rank in candidates if rank[:-2] == best]
        comparable = []
        for _, row, shared, strict in sorted(offers, key=lambda entry: entry[0])[:12]:
            listing_id, title, rolls = row[9]
            compared = {mid: (v, v2, tier) for mid, v, v2, tier in rolls}
            comparable.append(
                {
                    "id": listing_id,
                    "title": title or p.BASE.get(base, base),
                    "seller": row[5],
                    "prices": {c: n / row[7] for c, n in row[4].items()},
                    "strict": strict,
                    "variant": row[1],
                    "matches": [
                        {"index": i, "text": mod_text(row[1], mid, compared[mid][:2])}
                        for i, mid in enumerate(target)
                        if mid in shared
                    ],
                }
            )
        result.append(
            {
                "mods": mods,
                "n": len(prices),
                "price": statistics.median(prices) if prices else None,
                "approx": statistics.median(closest) if closest else None,
                "approxN": len(closest),
                "baseOnly": bool(best and best[2] == 0),
                "offers": comparable,
                "available": len(offers),
            }
        )
    emit("appraisal", hero=selection["hero"], items=result, date=market[0])


def market_rates():
    return exchange_rates((row[0], row[4], row[5], row[7]) for row in market[1])


def load_catalog():
    for base, uid, *_ in market[1]:
        p.BASE.setdefault(base, base.replace("_", " "))
        if uid:
            p.UNIQUE.setdefault(uid, [uid.replace("_", " "), base, []])
    book = market_rates()
    groups = collections.defaultdict(list)
    unique_variant_groups = collections.defaultdict(list)
    samples = {}
    trusted = not modifier_catalog_stale()
    for row in market[1]:
        base, uid, rarity, affixes, prices, _, level, count = row[:8]
        if not prices:
            continue
        converted = silver_price(prices, count, book)
        if converted is not None and prices.keys() <= {"gloomsilver", "rivenstone"}:
            coin = "gloomsilver"
            price = converted
        elif len(prices) == 1:
            coin, amount = next(iter(prices.items()))
            price = amount / count
        else:
            continue
        groups[(base, uid, rarity, BASE_FILTERS.get(base, [""])[0], coin)].append(price)
        forge = row[13] if len(row) > 13 else None
        if uid and rarity == "Unique" and type(forge) is int and forge in (0, 2):
            unique_variant_groups[(base, uid, forge, coin)].append(price)
        key = f"{base}|{uid}|{rarity}|{coin}"
        if key in samples and samples[key]["price"] <= price:
            continue
        mods = []
        for mid, values in affixes.items():
            mods.append(mod_text(uid, mid, values, trusted=trusted))
        samples[key] = {
            "level": level,
            "mods": mods,
            "kinds": [mod_kind(mid) for mid in affixes],
            "price": price,
        }
    tier_defs = {}
    for mid, affix in AFFIX_DEFS.items():
        ordinary = AFFIX_DEFS.get(mid.removeprefix("riven95_"), affix)
        tier_defs[mid] = [
            ordinary.get("BaseTags", []),
            ordinary.get("ExcludeTags", []),
            [
                [tier["Min"], tier["Max"]]
                for tier in affix.get("Tiers", [])
                if "Min" in tier and "Max" in tier
            ],
        ]
    sigils = {}
    folder = item_dir()
    if folder:
        try:
            table = json.loads((folder.parent / "Rifts/sigils.json").read_bytes())
            sigils = {
                "upsides": {r["Id"]: r["Name"] for r in table["upsides"]},
                "downsides": {
                    r["Id"]: r.get("Name")
                    or r["Text"].split(":")[0].replace("{0}", str(r.get("Value", "")))
                    for r in table["downsides"]
                },
            }
        except (OSError, ValueError, KeyError, TypeError):
            pass
    origin_ids = collections.defaultdict(set)
    for row in market[1]:
        for mid, origins in (row[12] if len(row) > 12 else {}).items():
            for origin in origins:
                origin_ids[origin].add(
                    f"{row[1]}/{mid}" if mid.startswith("unique:") else mid
                )
    hud = hud_market(market[1], book, SOCKET_RUNES)
    if p.MARKET_LEAGUE == "offline":
        hud["lootQuotes"]["offline"] = True
    if len(market) >= 5:
        hud["lootQuotes"]["leagueStart"] = market[4]
        hud["lootQuotes"]["league"] = market[3]
        hud["lootQuotes"]["snapshotOrigin"] = market_origin
        hud["lootQuotes"]["capped"] = market[2]
    emit(
        "catalog",
        tierDefs=tier_defs,
        sigils=sigils,
        socketRunes=SOCKET_RUNES,
        originIds={key: sorted(ids) for key, ids in origin_ids.items()},
        affixStats={
            mid: [mod.get("Stat"), mod.get("Mode"), mod.get("Tags", [])]
            for mid, affix in AFFIX_DEFS.items()
            if (mod := affix.get("Mod"))
        },
        modTypes={mid: a.get("Type") for mid, a in AFFIX_DEFS.items()},
        baseTags={k: sorted(v) for k, v in BASE_TAGS.items()},
        uniqueMods={
            uid: [search_template(line) for line in value[2] if line]
            for uid, value in p.UNIQUE.items()
            if len(value) > 2
        },
        baseHints=BASE_HINTS,
        baseFilters=BASE_FILTERS,
        exchange=book,
        **hud,
        marketRows=[
            [
                *k,
                statistics.median(v),
                min_price,
                len(v),
                sum(x <= min_price * 1.1 for x in v),
            ]
            for k, v in groups.items()
            for min_price in [min(v)]
        ],
        uniqueVariantRows=[
            [
                *key,
                statistics.median(values),
                floor,
                len(values),
                sum(v <= floor * 1.1 + 1e-10 for v in values),
            ]
            for key, values in sorted(unique_variant_groups.items())
            for floor in [min(values)]
        ],
        samples=samples,
        implicits=BASE_IMPLICITS,
        bases=p.BASE,
        uniques={k: v[:2] for k, v in p.UNIQUE.items()},
        primalUniques=sorted(p.PRIMAL_UNIQUES),
        date=market[0],
        snapshotOrigin=market_origin,
        count=len(market[1]),
        capped=market[2],
    )


def tier_ranges(base, ids, values, ilvl, mark, roll_bonus=0):
    if isinstance(mark, tuple):
        mark, observed = mark
        if observed:
            return [mark, observed]
    tags = BASE_TAGS.get(base, set())
    possible = set()
    for mid in ids:
        affix = AFFIX_DEFS.get(mid, {})
        ordinary = AFFIX_DEFS.get(mid.removeprefix("riven95_"), {})
        required = set(ordinary.get("BaseTags", []))
        if (
            not ordinary
            or (required and not required & tags)
            or set(ordinary.get("ExcludeTags", [])) & tags
        ):
            continue
        for rank, tier in enumerate(affix.get("Tiers", []), 1):
            number = "T0" if mid.startswith("riven95_") else f"T{rank}"
            if mark and number != mark:
                continue
            if ilvl and tier.get("ILvl", 0) > ilvl and not mark:
                continue
            ranges = [(tier["Min"], tier["Max"])]
            if "Min2" in tier:
                ranges.append((tier["Min2"], tier["Max2"]))
            if roll_bonus:
                # The clipboard contains rounded, boosted rolls, not the base roll.
                ranges = [
                    (
                        int(lo * (100 + roll_bonus) / 100 + 0.5),
                        int(hi * (100 + roll_bonus) / 100 + 0.5),
                    )
                    if lo >= 0 and lo == int(lo) and hi == int(hi)
                    else (lo, hi)
                    for lo, hi in ranges
                ]
            if len(ranges) != len(values) or not all(
                lo <= float(v) <= hi for v, (lo, hi) in zip(values, ranges)
            ):
                continue
            possible.add(
                (
                    number,
                    " / ".join(
                        f"{display_number(lo)}–{display_number(hi)}"
                        for lo, hi in ranges
                    ),
                )
            )
    if len(possible) == 1:
        number, limits = possible.pop()
        return [mark or "≈" + number, limits]
    if possible:
        ranks = sorted({rank for rank, _ in possible}, key=lambda rank: int(rank[1:]))
        return [
            mark or "≈" + "/".join(ranks),
            " / ".join(sorted({limits for _, limits in possible})),
        ]
    return [mark, ""] if mark else None


def listing_runes(row):
    return {
        "rune:" + k: [n, 0]
        for k, n in collections.Counter(
            key.casefold()
            for key in (row[11] if len(row) > 11 else [])
            if isinstance(key, str)
        ).items()
        if k in SOCKET_RUNES
    }


def clipboard_sockets(text):
    header = re.search(r"(?im)^Sockets?:[ \t]*(.*)$", text or "")
    if not header:
        return None
    names = [name.strip().casefold() for name in header[1].split("·")]
    counts = collections.Counter(names)
    effects = collections.defaultdict(list)
    for line in text[header.end() :].strip().splitlines():
        if line.startswith("---"):
            break
        match = re.fullmatch(
            r"(.+?)\s+\((.+?) in this socket:.*\)", line.strip(), re.IGNORECASE
        )
        if match:
            effects[match[2].casefold()].append(match[1].strip())
    return {
        "count": sum(bool(name) for name in names),
        "counts": dict(counts),
        "effects": dict(effects),
    }


def comparable_listing(row, groups=None, compact=False):
    affixes = {}
    for mid, values in row[3].items():
        key = f"{row[1]}/{mid}" if mid.startswith("unique:") else mid
        if groups is not None:
            name = search_template(p.label(row[1], mid))
            if name:
                groups[name].add(key)
        affixes[key] = values
    affixes.update(listing_runes(row))
    return [
        *row[:3],
        affixes,
        *row[4:9],
        ([row[9][0]] if compact else row[9]) if len(row) > 9 else None,
        listing_ranks(row),
        row[10] if len(row) > 10 else None,
        row[12] if len(row) > 12 else {},
        row[13] if len(row) > 13 else None,
        row[14] if len(row) > 14 else None,
    ]


def previous_comparables(base="", uid=""):
    return [
        [*comparable_listing(row), missing_at]
        for row, missing_at in recent_market_lots.visible()
        if not base or base == row[0] or (uid and uid == row[1])
    ]


def modifier_catalog_stale():
    return (
        game_catalog.CATALOG_MODE == "installed"
        and not game_catalog.catalog_is_current()
    )


def item(
    base,
    uid,
    rarity,
    title,
    lines,
    implicits,
    source,
    ilvl=None,
    warnings=None,
    socket_info=None,
    roll_bonus=0,
    older_roll=False,
    base_grade=None,
    identity_only=False,
    legacy_base="",
    catalog_stale=False,
    background=False,
):
    global current
    catalog_stale = catalog_stale or modifier_catalog_stale()
    current = (
        base,
        uid,
        rarity,
        title,
        lines,
        implicits,
        source,
        ilvl,
        warnings,
        socket_info,
        roll_bonus,
        older_roll,
        base_grade,
        identity_only,
        legacy_base,
        catalog_stale,
    )
    rows = [r for r in market[1] if not base or base == r[0] or (uid and uid == r[1])]
    catalog = collections.defaultdict(set)

    def add(mid, name):
        if name:
            catalog[search_template(name)].add(mid)

    for mid, name in p.LABEL.items():
        add(mid, name)
    if uid in p.UNIQUE:
        for i, name in enumerate(p.UNIQUE[uid][2]):
            add(f"{uid}/unique:{i}", name)
    marks = {}
    defences = BASE_FILTERS.get(base, ["", []])[1]
    local_labels = {
        name: {"defence_inc", "riven95_defence_inc"}
        for name in p.local_defence_labels(defences)
    }
    # Local defence rolls use the base's stat name on the tooltip and a shared ID in listings.
    origins = {}
    match_lines = lines
    if source == "clipboard":
        match_lines = []
        fixed_lines = {
            name.casefold()
            for name in p.UNIQUE.get(uid, [None, None, []])[2]
            if not re.search(r"\b[XY]\b", name)
        }
        for line in lines:
            if line.casefold() in fixed_lines:
                continue
            crit = re.fullmatch(
                r"Your Minions have (\d+(?:\.\d+)?)% increased damage on Critical Strikes",
                line,
                re.IGNORECASE,
            )
            if (
                crit
                and p.LABEL.get("minion_crit_multi")
                == "Your Minions have +X% to Critical Strike Multiplier"
            ):
                # Game display uses 2.5% increased critical damage per point of multiplier.
                value = round(float(crit[1]) / 2.5)
                line = render_mod(p.LABEL["minion_crit_multi"], value)
            match_lines.append(line)
    rolls = p.detected_rolls(
        match_lines,
        catalog.keys() | local_labels.keys(),
        marks,
        origins,
        ocr=source != "clipboard",
    )
    for name in rolls.keys() & local_labels.keys():
        catalog[name].update(local_labels[name])
        catalog[name].update(
            mid
            for mid in catalog.get("X% increased Defences", ())
            if uid
            and mid.startswith(f"{uid}/unique:")
            and name == max(local_labels, key=len)
        )
    # Prefer the longest matching template ("Slam Skills have..." over generic area).
    for name in list(rolls):
        if any(
            name.lower() in other.lower() and rolls[name] == v
            for other, v in rolls.items()
            if other != name
        ):
            del rolls[name]
    groups = collections.defaultdict(set)
    scoped_rows = [comparable_listing(row, groups=groups) for row in rows]
    for name, ids in catalog.items():
        if name in rolls or any(mid.startswith("riven95_") for mid in ids):
            groups[name].update(ids)

    if (
        source == "clipboard"
        and any(
            re.search(
                r"maximum Energy Shield\s*\(this item only\)", line, re.IGNORECASE
            )
            for line in lines
        )
        and not any(
            re.search(r"maximum Energy Shield\s*(?:\(crafted\))?$", line, re.IGNORECASE)
            for line in lines
        )
    ):
        label = "+X to maximum Energy Shield"
        for pool in (catalog, groups):
            pool[label] = {
                mid
                for mid in pool[label]
                if re.fullmatch(r"(?:riven95_)?es_local(?:_small)?", mid)
            }

    def side(ids):
        sides = {AFFIX_DEFS.get(mid, {}).get("Type") for mid in ids}
        return sides.pop() if len(sides) == 1 else None

    for key, rune in SOCKET_RUNES.items():
        name = rune["name"]
        label = "X × " + name
        groups[label].add("rune:" + key)
        if socket_info and name.casefold() in socket_info["counts"]:
            rolls[label] = [socket_info["counts"][name.casefold()]]
    tiers = {
        k: info
        for k, v in rolls.items()
        if not catalog_stale
        and (
            info := tier_ranges(
                base,
                catalog[k],
                v,
                ilvl,
                marks.get(k),
                0 if origins.get(k) == "Oathsworn" else roll_bonus,
            )
        )
        and (not uid or k in marks)
    }
    # A patch can start while this item is being evaluated, even though table
    # replacement itself is serialized on the service thread.
    if not catalog_stale and modifier_catalog_stale():
        catalog_stale = True
        current = (*current[:-1], True)
    tags = BASE_TAGS.get(base, set())
    emit(
        "item",
        rankCounts={mid: len(a.get("Tiers", [])) for mid, a in AFFIX_DEFS.items()},
        modTypes={mid: a.get("Type") for mid, a in AFFIX_DEFS.items()},
        origins=origins,
        sides={
            k: ("Rune" if any(mid.startswith("rune:") for mid in ids) else side(ids))
            for k, ids in groups.items()
        },
        socketInfo=socket_info,
        family=next(
            (
                label
                for tag, label in [
                    ("CoreTouched", "Core Touched"),
                    ("GnomeMade", "Gnome Made"),
                ]
                if tag in tags
            ),
            "",
        ),
        base=base,
        slot=BASE_FILTERS.get(base, [""])[0],
        uid=uid,
        primal=uid in p.PRIMAL_UNIQUES,
        rarity=rarity,
        title=title,
        ilvl=ilvl,
        rows=scoped_rows,
        previousRows=previous_comparables(base, uid),
        mods={k: sorted(v) for k, v in groups.items()},
        tiers=tiers if not catalog_stale else {},
        rolls=rolls,
        implicit=implicits,
        olderRoll=older_roll,
        identityOnly=identity_only or catalog_stale,
        catalogStale=catalog_stale,
        legacyIdentityBase=legacy_base,
        baseGrade=base_grade,
        scanWarnings=warnings or [],
        lines=lines,
        source=source,
        background=background,
    )


report_ocr = PreparedReportOcr()


def report_tooltip_image(hwnd, point):
    """Capture only the small game-client area surrounding the original cursor."""
    from game_search import is_game_window
    from PIL import ImageGrab

    user = p.user
    user.WindowFromPoint.argtypes = [wintypes.POINT]
    user.WindowFromPoint.restype = wintypes.HWND
    user.GetAncestor.argtypes = [wintypes.HWND, wintypes.UINT]
    user.GetAncestor.restype = wintypes.HWND
    cursor = wintypes.POINT()

    def stable():
        return (
            user.GetForegroundWindow() == hwnd
            and user.GetCursorPos(ctypes.byref(cursor))
            and (cursor.x, cursor.y) == (point.x, point.y)
            and user.GetAncestor(user.WindowFromPoint(cursor), 2) == hwnd
        )

    if not stable() or not is_game_window(hwnd):
        return None
    client = wintypes.RECT()
    origin = wintypes.POINT()
    if not p.user.GetClientRect(
        hwnd, ctypes.byref(client)
    ) or not p.user.ClientToScreen(hwnd, ctypes.byref(origin)):
        return None
    left, top = origin.x, origin.y
    right, bottom = left + client.right, top + client.bottom
    if not (left <= point.x < right and top <= point.y < bottom):
        return None
    bounds = (
        max(left, point.x - 510),
        max(top, point.y - 360),
        min(right, point.x + 510),
        min(bottom, point.y + 470),
    )
    if not stable():
        return None
    try:
        image = ImageGrab.grab(bounds, all_screens=True)
    except OSError:
        return None
    if not stable():
        image.close()
        return None
    return image


def capture(*, focus_timed_out=False):
    global last_capture
    last_capture = None
    point = wintypes.POINT()
    p.user.GetCursorPos(ctypes.byref(point))
    hwnd = p.user.GetForegroundWindow()
    if focus_timed_out or not p.foreground_game(hwnd):
        emit("scanning", x=point.x, y=point.y)
        emit(
            "unreadable",
            reason="focus",
            detail="foreground-lost",
            catalogState=game_catalog.CATALOG_MODE,
            message="Наведи курсор на предмет в Broken Oath.",
        )
        return
    from clipboard_item import fresh_text, parse_item

    copy_diagnostics = {}
    diagnostics = {}

    def parse(text):
        return parse_item(
            text,
            p.BASE,
            p.UNIQUE,
            BASE_IMPLICITS,
            BASE_FILTERS,
            p.PRIMAL_UNIQUES,
            UNIQUE_FLAVOUR,
            base_types=BASE_TYPES,
            base_aliases=BASE_NAME_ALIASES,
            unique_aliases=UNIQUE_NAME_ALIASES,
            diagnostics=diagnostics,
            matches_affix=p.matches_catalog_affix
            if game_catalog.catalog_is_current()
            else None,
        )

    try:
        text = fresh_text(
            p.user, p.capture_binding, copy_diagnostics, expected_hwnd=hwnd
        )
        copied, report_image = clipboard_result_with_report_image(
            text,
            parse,
            lambda: report_tooltip_image(hwnd, point),
            copy_diagnostics.get("detail"),
        )
    finally:
        # Keep the original game tooltip unobstructed until we have the clipboard or fallback image.
        emit("scanning", x=point.x, y=point.y)
    if copied:
        from clipboard_item import observed_base_grade, roll_bonus

        item(
            *copied,
            socket_info=clipboard_sockets(text),
            roll_bonus=roll_bonus(text),
            base_grade=observed_base_grade(text),
            older_roll=bool(re.search(r"(?im)^\s*older roll:", text)),
            identity_only=bool(diagnostics.get("identity_only"))
            or game_catalog.CATALOG_MODE != "installed",
        )
    else:
        identity = {}
        if report_image is not None:
            try:
                with report_image:
                    identity = report_image_identity(
                        report_image, report_ocr.recognize, p.BASE, p.UNIQUE
                    )
            except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired):
                pass
        handoff_lost = copy_diagnostics.get("detail") == "foreground-lost"
        reason = "focus" if handoff_lost else ("format" if text else "copy")
        emit(
            "unreadable",
            **identity,
            reason=reason,
            detail="item-format-unrecognized"
            if text
            else copy_diagnostics.get("detail"),
            catalogState=game_catalog.CATALOG_MODE,
            message="Игра не передала распознаваемый предмет. Наведи курсор и повтори проверку.",
        )


def capture_ready(wait_for_game):
    if wait_for_game and not wait_for_game_focus(p.foreground_game):
        capture(focus_timed_out=True)
        return
    capture()


def scan(path, image, cursor):
    global last_capture
    first_rows = p.recognize(path)
    if image is not None:
        last_capture = (image.copy(), first_rows)
    lines = hovered_item_lines(first_rows)
    choices = p.candidates(lines, cursor)
    if not choices and image is not None:
        lines = enlarged_tooltip_lines(image, first_rows, p.recognize)
        choices = p.candidates(lines, cursor)
    if image is not None:
        last_capture = (last_capture[0], lines or first_rows)
    if not choices:
        emit(
            "unreadable",
            message="Не удалось определить предмет. Выбери базу или уник вручную.",
        )
        return
    _, base, uid, rarity, i = choices[0]
    anchor = lines[i]
    left, top = p.pos(anchor["x"]), p.pos(anchor["y"])
    header_index = next(
        (
            j
            for j, s in enumerate(lines)
            if abs(p.pos(s["x"]) - left) < 24
            and 0 <= p.pos(s["y"]) - top <= 130
            and re.match(r"^(Magic|Rare|Normal|Unique)\s", s["text"], re.IGNORECASE)
        ),
        i,
    )
    centered_rune = base == "dwarven_rune" and re.fullmatch(
        r"dwarven rune (normal|magic|rare|unique)", p.norm(anchor["text"])
    )
    body_left = None
    if centered_rune:
        body_left = next(
            (
                p.pos(row["x"])
                for row in lines
                if 0 < p.pos(row["y"]) - top < 300
                and left - 210 <= p.pos(row["x"]) <= left
                and (
                    row["text"].lower().startswith("market:")
                    or p.norm(row["text"]).endswith("to maximum life")
                )
            ),
            None,
        )
    warnings = []
    explicit, implicit = p.item_lines(
        lines, header_index, image, base, body_left, warnings
    )
    bottom = p.pos(lines[header_index]["y"])
    parts = []
    for line in reversed(lines[:header_index]):
        y = p.pos(line["y"])
        if abs(p.pos(line["x"]) - left) >= 24 or y >= bottom:
            continue
        if bottom - y > 55 or p.norm(line["text"]) == "currently equipped":
            break
        if re.search(
            r"[+%•]|\b(?:guardian drops|monsters|item rarity|pack size|rupture)\b",
            line["text"],
            re.IGNORECASE,
        ):
            break
        name_part = re.sub(
            r"^(?:Buy\s+)+", "", line["text"].strip(), flags=re.IGNORECASE
        )
        if not name_part or re.fullmatch(r"(?:Buy\s*)+", name_part, re.IGNORECASE):
            break
        parts.append(name_part)
        bottom = y
        if header_index != i and line is anchor:
            break
    title = " ".join(reversed(parts)) or None
    if centered_rune:
        title = next(
            (
                row["text"].strip()
                for row in sorted(lines, key=lambda row: p.pos(row["y"]), reverse=True)
                if 6 < top - p.pos(row["y"]) < 48
                and abs(p.pos(row["x"]) - left) < 150
                and re.search(r"\bdwarven rune\b", row["text"], re.IGNORECASE)
            ),
            title,
        )
    if is_socket_rune(base):
        rarity = ""
        title = p.BASE.get(base, base)
        if p.norm(anchor["text"]).endswith(" rune") and not title.lower().endswith(
            " rune"
        ):
            title += " Rune"
    if uid:
        prefix = (
            "Emberforged "
            if p.norm(title or anchor["text"]).startswith("emberforged ")
            else ""
        )
        title = prefix + p.UNIQUE[uid][0]
    if not title:
        title = p.BASE[base]
    left, top = p.pos(anchor["x"]), p.pos(anchor["y"])
    top = p.pos(lines[header_index]["y"])
    header = " ".join(
        s["text"]
        for s in lines
        if -15 <= p.pos(s["x"]) - left < 440 and abs(p.pos(s["y"]) - top) < 65
    )
    from clipboard_item import observed_base_grade

    grade_header = "\n".join(
        row["text"]
        for row in lines
        if -15 <= p.pos(row["x"]) - left < 440 and 0 <= p.pos(row["y"]) - top < 145
    )
    level = re.search(r"item level\s+(\d+)", header, re.IGNORECASE)
    item(
        base,
        uid,
        rarity,
        title,
        explicit,
        implicit,
        "ocr",
        int(level[1]) if level else None,
        warnings,
        base_grade=observed_base_grade(grade_header),
        identity_only=game_catalog.CATALOG_MODE != "installed",
    )


def refresh():
    try:
        queue_in.put(("market", p.download(market)))
    except Exception as exc:
        logging.getLogger(__name__).debug("Market refresh failed", exc_info=True)
        queue_in.put(("market-refresh-failed", exc))


def read_commands():
    for line in sys.stdin:
        try:
            data = json.loads(line)
            queue_in.put(("command", data))
        except ValueError:
            continue
    queue_in.put(("exit", None))


def update_item_catalog(reloader, now, market_refreshing):
    if current and not current[-1] and modifier_catalog_stale():
        item(*current, background=True)
    # The market worker normalizes listings with the shared catalog.
    # Never replace its tables before receiving its terminal event.
    replacement = reloader.poll(now, can_replace=not market_refreshing)
    if replacement:
        for live, fresh in zip((p.BASE, p.UNIQUE, p.LABEL), replacement):
            live.clear()
            live.update(fresh)
        p.refresh_catalog_caches()
        load_catalog()


def main():
    global market, market_origin, next_market_check
    ctypes.windll.shcore.SetProcessDpiAwareness(2)
    captures = CaptureRequests(
        lambda: queue_in.put(("capture", None)),
        now=time.monotonic,
        on_expired=lambda token: emit("capture-expired", id=token),
    )
    threading.Thread(
        target=p.hotkeys, args=(queue_in, stop, captures.request), daemon=True
    ).start()
    threading.Thread(target=read_commands, daemon=True).start()
    threading.Thread(target=hud_drag.watch, args=(emit,), daemon=True).start()
    load_catalog()
    if len(sys.argv) == 3 and sys.argv[1] == "--tooltip-file":
        from PIL import Image

        path = pathlib.Path(sys.argv[2]).resolve()
        with Image.open(path) as img:
            scan(path, img, (45, 65))
    refreshing = False
    refresh_started = None
    market_failed = False
    previous_foreground = None
    catalog_reload = game_catalog.CatalogReload()
    next_catalog_check = 0
    while True:
        try:
            captures.expire()
            now = time.monotonic()
            if now >= next_catalog_check:
                next_catalog_check = now + 1
                update_item_catalog(catalog_reload, now, refreshing)
            foreground = p.foreground_game()
            if foreground != previous_foreground:
                if foreground:
                    report_ocr.prepare()
                else:
                    report_ocr.close()
                rect = wintypes.RECT()
                point = None
                if foreground and p.user.GetWindowRect(
                    p.user.GetForegroundWindow(), ctypes.byref(rect)
                ):
                    point = {
                        "x": (rect.left + rect.right) // 2,
                        "y": (rect.top + rect.bottom) // 2,
                    }
                emit("game-foreground", active=foreground, point=point)
                previous_foreground = foreground
            if (
                p.MARKET_LEAGUE != "offline"
                and not refreshing
                and time.monotonic() >= next_market_check
            ):
                refreshing = True
                refresh_started = time.monotonic()
                next_market_check = next_refresh_at(refresh_started)
                threading.Thread(target=refresh, daemon=True).start()
            try:
                k, v = queue_in.get(timeout=1)
            except queue.Empty:
                continue
            if k == "exit":
                break
            if k == "command" and v.get("type") == "capture-key":
                p.capture_binding = v.get("key", "")
                p.capture_overlay = v.get("overlay", 0)
                hud_drag.set_price_window(v.get("searchWindow", p.capture_overlay))
            if k == "command" and v.get("type") == "hud-window":
                hud_drag.window = int(v.get("id", 0))
            if k == "capture":
                captures.prepare(lambda token: emit("prepare-capture", id=token))
            if k == "command" and v.get("type") == "capture-ready":
                captures.complete(
                    v.get("id"),
                    lambda command=v: capture_ready(command.get("waitForGame")),
                )
            if k == "command" and v.get("type") == "scan-evidence":
                if last_capture:
                    img, rows = last_capture
                    buffer = io.BytesIO()
                    img.save(buffer, format="PNG")
                    emit(
                        "scan-evidence",
                        image=base64.b64encode(buffer.getvalue()).decode("ascii"),
                        rows=[
                            {"x": p.pos(r["x"]), "y": p.pos(r["y"]), "text": r["text"]}
                            for r in rows
                        ],
                    )
                else:
                    emit("scan-evidence")
            if k == "market":
                refreshing = False
                next_market, next_origin = v
                changed = next_market is not market
                if changed or next_origin != market_origin:
                    if changed and next_origin == "live":
                        recent_market_lots.observe(market, next_market)
                    market, market_origin = next_market, next_origin
                    load_catalog()
                    if changed and current:
                        item(*current, background=True)
                if next_origin == "live" and market_failed:
                    market_failed = False
                    emit("market-refresh-state", failed=False)
            if k == "market-refresh-failed":
                refreshing = False
                if refresh_started is not None:
                    next_market_check = next_refresh_at(
                        refresh_started, time.monotonic(), v
                    )
                if market_origin == "live":
                    market_origin = "cached"
                    load_catalog()
                if not market_failed:
                    market_failed = True
                    emit("market-refresh-state", failed=True)
            if k == "status":
                emit("status", message=v)
            if k == "command" and v.get("type") == "game-search":
                stale = (current and current[-1]) or modifier_catalog_stale()
                if stale and (v.get("mods") or v.get("submit") is True):
                    emit(
                        "game-search-result",
                        requestId=v.get("requestId"),
                        result="failed",
                    )
                    continue
                from game_search import apply

                try:
                    result = apply(
                        v.get("name", ""),
                        v.get("mods", ""),
                        submit=v.get("submit") is True,
                        deadline=v.get("deadline", 0),
                    )
                except (OSError, ValueError):
                    result = "failed"
                emit("game-search-result", requestId=v.get("requestId"), result=result)
            if k == "command" and v.get("type") == "trade-search":
                item("", "", "", "Item search", [], [], "trade")
            if k == "command" and v.get("type") == "search-rows":
                emit(
                    "search-rows",
                    rows=[comparable_listing(row, compact=True) for row in market[1]],
                    previousRows=previous_comparables(),
                    date=market[0],
                )
            if k == "command" and v.get("type") == "appraise":
                appraise(v)
            if k == "command" and v.get("type") == "listing-card":
                lid = v.get("id")
                row = next(
                    (r for r in market[1] if len(r) > 9 and r[9][0] == lid), None
                )
                emit("listing-card", id=lid, card=listing_card(row) if row else None)
            if k == "command" and v.get("type") == "market-lots":
                listing_details(v)
            if k == "command" and v.get("type") == "item":
                base = v.get("base", "")
                uid = v.get("uid", "")
                rarity = v.get("rarity", "")
                if uid in p.UNIQUE:
                    base = p.UNIQUE[uid][1]
                    rarity = "Unique"
                if base in p.BASE:
                    item(
                        base,
                        uid,
                        rarity,
                        p.UNIQUE[uid][0] if uid in p.UNIQUE else p.BASE[base],
                        [],
                        [],
                        "manual",
                    )
        except Exception as exc:
            logging.getLogger(__name__).debug("Scanner event failed", exc_info=True)
            emit("unreadable", message=str(exc))
    stop.set()
    report_ocr.close()


if __name__ == "__main__":
    main()
