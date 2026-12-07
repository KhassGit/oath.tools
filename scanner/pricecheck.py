import collections
import concurrent.futures
import ctypes
import gzip
import json
import logging
import os
import pathlib
import re
import subprocess
import tempfile
import unicodedata
from bisect import bisect_right
from ctypes import wintypes
from datetime import datetime
from functools import lru_cache

from market_transport import PAGE_PARALLELISM, MarketTransport, fetch_pages, retry_after
from riven_growth import growth_factor
from tier_badges import read_badges
from verify_badges import verify_badges

HERE = pathlib.Path(__file__).resolve().parent
CACHE = pathlib.Path(os.environ["LOCALAPPDATA"]) / "BrokenOathPricecheck"
MARKET_LEAGUE = os.environ.get("OATH_MARKET_LEAGUE", "am1-sc-trade")
if not re.fullmatch(r"[a-z0-9-]{1,60}", MARKET_LEAGUE):
    MARKET_LEAGUE = "offline"
CACHE_FILE = "market-" + MARKET_LEAGUE + ".gz"
API = "https://api.playbrokenoath.com/v1/"
from catalog import (
    AFFIX_DEFS,
    BASE_IMPLICITS,
    PRIMAL_UNIQUES,
    is_socket_rune,
    load,
    search_template,
)

BASE, UNIQUE, LABEL = load()
PLURAL_TEMPLATES = {}


def refresh_catalog_caches():
    PLURAL_TEMPLATES.clear()
    PLURAL_TEMPLATES.update(
        (search_template(v), v) for v in LABEL.values() if "|plural(" in v
    )
    PLURAL_TEMPLATES.update(
        (search_template(mod), mod)
        for _, _, mods in UNIQUE.values()
        for mod in mods
        if "|plural(" in mod
    )
    for cached in (
        riven_bounds,
        riven_templates,
        catalog_word_pairs,
        split_word_pattern,
        roll_pattern,
    ):
        cached.cache_clear()


user = ctypes.windll.user32
user.GetForegroundWindow.restype = wintypes.HWND


def norm(s):
    return " ".join(re.findall(r"[a-z0-9]+", s.lower()))


def free_slots(rarity, slot, affixes):
    limits = {"Magic": 1, "Rare": 3}
    cap = limits.get(rarity)
    if not cap or slot not in {
        "MainHand",
        "OffHand",
        "Helm",
        "Gloves",
        "Boots",
        "Chest",
        "Belt",
        "Ring",
        "Amulet",
    }:
        return None
    if any(a.get("bScar93") for a in affixes):
        return None
    sides = [AFFIX_DEFS.get(a["affixId"].lower(), {}).get("Type") for a in affixes]
    if any(s not in ("Prefix", "Suffix") for s in sides):
        return None
    prefix, suffix = cap - sides.count("Prefix"), cap - sides.count("Suffix")
    return [prefix + suffix, prefix, suffix] if min(prefix, suffix) >= 0 else None


def compact(x):
    it = x["item"]
    prices = {k: v for k, v in (x.get("price_resources") or {}).items() if v > 0}
    if x["price_gold"] > 0:
        prices["gold"] = x["price_gold"]
    mods = {
        a["affixId"].lower(): [a["value"], a.get("value2", 0)]
        for a in it.get("affixes", [])
    }
    return [
        x["base"].lower(),
        (x.get("unique") or "").lower(),
        x["rarity"],
        mods,
        prices,
        x["seller"],
        x["item_level"],
        max(1, it.get("count", 1)),
        free_slots(x["rarity"], x.get("slot"), it.get("affixes", [])),
        [
            x["id"],
            it.get("name", ""),
            [
                [a["affixId"].lower(), a["value"], a.get("value2", 0), a.get("tier")]
                for a in it.get("affixes", [])
            ],
        ],
        it.get("sockets"),
        it.get("runes") or [],
        {
            a["affixId"].lower(): tags
            for a in it.get("affixes", [])
            if (
                tags := [
                    name
                    for key, name in (
                        ("bCrafted", "Crafted"),
                        ("bOath83", "Oath"),
                        ("bScar93", "Scar"),
                    )
                    if a.get(key)
                ]
            )
        },
        it.get("forged79"),
        normalized_listing_time(x.get("listed_at")),
        {
            a["affixId"].lower(): factor
            for a in it.get("affixes", [])
            if (factor := growth_factor(a["affixId"], a.get("rivenGrowNG"))) is not None
        },
    ]


get = MarketTransport(API).get


def market_time(value):
    if not isinstance(value, str):
        return None
    try:
        time = datetime.fromisoformat(value)
    except ValueError:
        return None
    return time if time.utcoffset() is not None else None


def normalized_listing_time(value):
    time = market_time(value)
    return time.isoformat() if time is not None else None


def valid_market_cache(cache, league):
    return (
        isinstance(cache, list)
        and len(cache) >= 5
        and cache[3] == league
        and market_time(cache[0]) is not None
        and isinstance(cache[1], list)
        and all(
            isinstance(row, list)
            and len(row) >= 14
            and all(isinstance(value, str) for value in row[:3])
            and isinstance(row[3], dict)
            and isinstance(row[4], dict)
            and isinstance(row[9], list)
            and bool(row[9])
            and isinstance(row[11], list)
            and isinstance(row[12], dict)
            for row in cache[1]
        )
    )


def download(cache):
    if MARKET_LEAGUE == "offline":
        return ["", [], False], None
    directory = "market/" + MARKET_LEAGUE + "/"
    with concurrent.futures.ThreadPoolExecutor(2) as workers:
        schedule_request = workers.submit(get, "leagues.json")
        index_request = workers.submit(get, directory + "index.json")
        failures = [
            error
            for future in (schedule_request, index_request)
            if (error := future.exception()) is not None
        ]
        if failures:
            raise max(failures, key=lambda error: retry_after(error) or 0)
        schedule = schedule_request.result()
        idx = index_request.result()
    league = next(
        (
            row
            for row in schedule["leagues"]
            if row["id"] == MARKET_LEAGUE and row["trade"]
        ),
        None,
    )
    if league is None:
        raise ValueError("Selected public trade league is unavailable")
    generated = market_time(idx.get("generated_at"))
    if idx.get("league") != league["id"] or generated is None:
        raise ValueError("Invalid market index league or timestamp")
    files = idx["files"]
    if (
        not isinstance(files, list)
        or not all(
            isinstance(file, str) and re.fullmatch(r"page-[1-9]\d*\.json", file)
            for file in files
        )
        or len(set(files)) != len(files)
    ):
        raise ValueError("Invalid market index page list")

    total = idx.get("total")
    if type(total) is not int or total < 0:
        raise ValueError("Invalid market index listing count")

    if valid_market_cache(cache, league["id"]):
        cached_time = market_time(cache[0])
        if cached_time > generated:
            return cache, "cached"
        if (
            cached_time == generated
            and len(cache[1]) == total
            and all(len(row) >= 16 for row in cache[1])
            and cache[2] == idx.get("capped")
            and cache[4] == league["starts_at"]
        ):
            return cache, "live"

    def read_page(file):
        page = get(directory + file)
        if (
            page.get("league") != league["id"]
            or market_time(page.get("generated_at")) != generated
            or page.get("page") != int(file[5:-5])
            or not isinstance(page.get("listings"), list)
            or page.get("count") != len(page["listings"])
        ):
            raise ValueError("Market page does not match the current index")
        return page["listings"]

    with concurrent.futures.ThreadPoolExecutor(PAGE_PARALLELISM) as workers:
        unique = {}
        for page in fetch_pages(files, read_page, workers):
            for listing in page:
                key = listing["id"]
                if key in unique:
                    raise ValueError("Duplicate listing in market snapshot")
                unique[key] = compact(listing)
    if len(unique) != total:
        raise ValueError("Market snapshot listing count does not match the index")
    result = [
        idx["generated_at"],
        list(unique.values()),
        idx.get("capped"),
        league["id"],
        league["starts_at"],
    ]
    try:
        save_cache(result)
    except OSError:
        logging.getLogger(__name__).debug(
            "Market disk cache unavailable", exc_info=True
        )
    return result, "live"


def save_cache(result):
    CACHE.mkdir(exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=CACHE, delete=False) as f:
            temporary = pathlib.Path(f.name)
            payload = json.dumps(result, separators=(",", ":")).encode()
            f.write(gzip.compress(payload, compresslevel=3))
        os.replace(temporary, CACHE / CACHE_FILE)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def read_cache():
    if MARKET_LEAGUE != "offline":
        try:
            path = CACHE / CACHE_FILE
            cache = json.loads(gzip.decompress(path.read_bytes()))
            if valid_market_cache(cache, MARKET_LEAGUE):
                return cache
        except (OSError, ValueError):
            pass
    return ["", [], False]


def recognize(path):
    result = subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(HERE / "ocr.ps1"),
            str(path),
        ],
        capture_output=True,
        check=False,
        creationflags=0x08000000,
        timeout=18,
    )
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors="replace")[-450:])
    return json.loads(result.stdout.decode("utf-8-sig"))


def pos(v):
    return v[0] if isinstance(v, list) else v


RARITY_HEADER = re.compile(r"^(normal|magic|rare|unique)(?: |$)")


def nearby_spelling(observed, expected):
    """Allow one OCR insertion, deletion or substitution in a substantial label."""
    a = observed.replace(" ", "")
    b = expected.replace(" ", "")
    if min(len(a), len(b)) < 7 or abs(len(a) - len(b)) > 1:
        return False
    if len(a) > len(b):
        a, b = b, a
    for i, char in enumerate(a):
        if char != b[i]:
            return a[i + (len(a) == len(b)) :] == b[i + 1 :]
    return True


def title_confirmed_base(above, y, header, titles, base_names):
    # Require an exact item title before tolerating a damaged base label.
    text = ""
    for h, part in reversed(above):
        if y - h > 64 or RARITY_HEADER.match(part):
            break
        text = (part + " " + text).strip()
        if text in titles:
            ids = {base for base, _ in titles[text]}
            observed = re.split(r"\btier\s+\d+", header, maxsplit=1)[0].strip()
            matches = {
                base
                for name, base in base_names
                if base in ids and nearby_spelling(observed, name)
            }
            return matches.pop() if len(matches) == 1 else None
        y = h
    return None


def equipment_candidates(lines, cursor, titles, base_names):
    """Anchor identity and variant to the rarity line in the hovered tooltip."""
    found = []
    for i, row in enumerate(lines):
        header = norm(row["text"])
        clipped = header.startswith("nique ")
        match = RARITY_HEADER.match("u" + header if clipped else header)
        if not match:
            continue
        x, y = pos(row["x"]), pos(row["y"])
        rarity = match[1].title()
        column = sorted(
            (pos(part["y"]), norm(part["text"]))
            for part in lines
            if abs(pos(part["x"]) - x) <= 24
        )
        above = [(h, t) for h, t in column if h < y]
        below = [(h, t) for h, t in column if h > y]
        base_text = match.string[match.end() :].strip()
        for h, text in below[:2]:
            if h - y > 110 or RARITY_HEADER.match(text):
                break
            base_text += " " + text
        fits = [
            (len(name), base)
            for name, base in base_names
            if name and (base_text.strip() + " ").startswith(name + " ")
        ]
        if (
            not fits
            and rarity in {"Normal", "Magic", "Rare"}
            and re.search(r"\bidol\b", header)
        ):
            # Idol headers give the shape; the base is in the wrapped item title.
            title_parts = []
            previous = y
            for height, part in reversed(above):
                if previous - height > 55 or RARITY_HEADER.match(part):
                    break
                title_parts.insert(0, part)
                previous = height
                if len(title_parts) == 3:
                    break
            title = " " + " ".join(title_parts) + " "
            matches = [
                (len(n), b)
                for n, b in base_names
                if b.startswith("idol_") and " " + n + " " in title
            ]
            if len(matches) == 1:
                fits = matches
        corrected_base = False
        if not fits and rarity == "Unique":
            candidate = title_confirmed_base(
                above, y, match.string[match.end() :], titles, base_names
            )
            if candidate:
                fits = [(0, candidate)]
                corrected_base = True
        if not fits:
            continue
        base = max(fits)[1]
        distance = abs(cursor[0] - x) + abs(cursor[1] - y)
        if rarity != "Unique":
            found.append((distance, base, "", rarity, i))
            continue
        title = ""
        alternatives = set()
        previous = y
        matches = []
        for h, text in reversed(above):
            if previous - h > 64 or RARITY_HEADER.match(text):
                break
            title = (text + " " + title).strip()
            if title in titles:
                matches = [entry for entry in titles[title] if entry[0] == base]
                break
            if clipped and len(title) >= 6:
                # A covered left edge can remove the initial letter of both rows.
                alternatives.update(
                    candidate
                    for candidate, variants in titles.items()
                    if candidate[1:] == title and any(b == base for b, _ in variants)
                )
            folded = title.replace("l", "i")
            for candidate, variants in titles.items():
                if (
                    candidate.replace("l", "i") == folded
                    or (not corrected_base and nearby_spelling(title, candidate))
                ) and any(b == base for b, _ in variants):
                    alternatives.add(candidate)
            previous = h
        if not matches and len(alternatives) == 1:
            matches = [
                entry for entry in titles[alternatives.pop()] if entry[0] == base
            ]
        if not matches:
            continue
        primal = all(uid in PRIMAL_UNIQUES for _, uid in matches)
        for h, text in below:
            if (
                h - y > 300
                or RARITY_HEADER.match(text)
                or text.startswith(
                    (
                        "if equipped",
                        "currently equipped",
                        "requires level",
                        "forge potential",
                        "red shards",
                        "market",
                    )
                )
            ):
                break
            if re.match(r"^pr[i1l]ma[l1i](?:$| vowbound\b)", text):
                primal = True
                break
        for _, uid in matches:
            if (uid in PRIMAL_UNIQUES) == primal:
                found.append((distance, base, uid, rarity, i))
    return found


def candidates(lines, cursor):
    found = []
    titles = collections.defaultdict(list)
    for uid, (name, base, _) in UNIQUE.items():
        title = norm(name)
        titles[title].append((base, uid))
        titles["emberforged " + title].append((base, uid))
    base_names = [(norm(n), b) for b, n in BASE.items()]
    confirmed = equipment_candidates(lines, cursor, titles, base_names)
    if confirmed:
        return sorted(set(confirmed))
    for i, line in enumerate(lines):
        text = norm(line["text"])
        x, y = pos(line["x"]), pos(line["y"])
        nearby = [
            norm(s["text"])
            for s in lines
            if abs(pos(s["x"]) - x) < 100 and y - 4 <= pos(s["y"]) <= y + 145
        ]
        distance = abs(x - cursor[0]) + abs(y - cursor[1])
        if text == "dwarven rune unique":
            # Rune cards center each line separately and put rarity after the base.
            above = sorted(
                (pos(row["y"]), norm(row["text"]))
                for row in lines
                if 4 < y - pos(row["y"]) <= 90 and abs(pos(row["x"]) - x) <= 210
            )
            for count in (1, 2):
                name = " ".join(part for _, part in above[-count:])
                matches = [
                    (b, uid) for b, uid in titles.get(name, ()) if b == "dwarven_rune"
                ]
                if len(matches) == 1:
                    b, uid = matches[0]
                    found.append((distance - 250, b, uid, "Unique", i))
                    break
        rune_header = re.fullmatch(r"dwarven rune (normal|magic|rare)", text)
        if rune_header:
            found.append(
                (distance - 250, "dwarven_rune", "", rune_header[1].title(), i)
            )
        rarity = next(
            (
                r
                for r in ("Normal", "Magic", "Rare", "Unique")
                if text.startswith(r.lower() + " ")
            ),
            "",
        )
        # Magic items often put the base between a prefix and a suffix; idols give
        # only their shape on the rarity line. Stackable currency has no rarity line.
        hint = next(
            (
                r
                for r in ("Normal", "Magic", "Rare")
                if any(re.search(r"\b" + r.lower() + r"\b", v) for v in nearby)
            ),
            "",
        )
        for n, b in base_names:
            exact = text in (n, n + " rune", n + " material")
            if is_socket_rune(b) and text in (n, n + " rune"):
                found.append(
                    (
                        distance - 500 if text.endswith(" rune") else distance + 40,
                        b,
                        "",
                        "",
                        i,
                    )
                )
            elif exact and (
                is_socket_rune(b)
                or b.startswith("matpack_")
                or hint
                or any("item level" in v for v in nearby)
            ):
                found.append((distance + 60, b, "", hint, i))
            elif (
                hint
                and len(n) > 5
                and (" " + n + " ") in (" " + text + " ")
                and not rarity
            ):
                found.append((distance + 120, b, "", hint, i))
    return sorted(set(found))


def reading_order(lines):
    """Windows OCR can split a coloured roll into horizontally adjacent fragments."""
    row = []
    for line in sorted(lines, key=lambda entry: pos(entry["y"])):
        if row and pos(line["y"]) - pos(row[0]["y"]) > 5:
            yield from sorted(row, key=lambda entry: pos(entry["x"]))
            row = []
        row.append(line)
    yield from sorted(row, key=lambda entry: pos(entry["x"]))


def compact_riven_lines(image, left, top, stop):
    """Recover red affixes even when the OCR engine drops the whole line and tier badge."""
    left = max(0, int(left))
    top = max(0, int(top))
    width = min(385, image.width - left)
    bottom = min(int(stop), image.height)
    if width < 30 or bottom <= top:
        return []
    strip = image.crop((left, top, left + width, bottom)).convert("RGB")
    bands = []
    for y in range(strip.height):
        pixels = strip.crop((0, y, min(width, 215), y + 1)).getdata()
        if sum(r > 165 and r > 1.6 * max(g, b) for r, g, b in pixels) < 4:
            continue
        if bands and y - bands[-1][1] <= 4:
            bands[-1][1] = y
        else:
            bands.append([y, y])
    recovered = []
    previous_end = None
    paragraph = []
    for start, end in bands:
        if not 5 <= end - start <= 29:
            continue
        row = strip.crop((0, max(0, start - 5), width, min(strip.height, end + 6)))
        with tempfile.TemporaryDirectory() as tmp:
            file = pathlib.Path(tmp) / "red-roll.png"
            row.resize((row.width * 3, row.height * 3)).getchannel("R").point(
                lambda v: 255 if v > 160 else 0
            ).save(file)
            words = [
                s["text"] for s in reading_order(recognize(file)) if pos(s["x"]) < 180
            ]
        if previous_end is None or start - previous_end > 2 * (end - start + 1):
            paragraph.clear()
        previous_end = end
        paragraph.append(" ".join(words))
        # A tier badge may sit beside the first line of a wrapped modifier.
        text = " ".join(re.sub(r"\bT[0O]\b", "", part) for part in paragraph)
        if detected_rolls([text], riven_templates()):
            recovered.append(text + " T0")
            # Retain the text for a longer hybrid label on the next line.
            if not re.search(r"\band\s*$", text, re.IGNORECASE):
                paragraph.clear()
    return recovered


@lru_cache(maxsize=1)
def riven_bounds():
    bounds = collections.defaultdict(list)
    for mid, affix in AFFIX_DEFS.items():
        if mid.startswith("riven95_"):
            for tier in affix.get("Tiers", []):
                if "Min" in tier and "Max" in tier:
                    bounds[label("", mid)].append((tier["Min"], tier["Max"]))
    return bounds


# Only the defensive families corroborated in official live item data. Neither
# the unscaled catalogue maximum nor an estimated source tier is a tooltip cap.
GROWN_RIVEN_OCR_IDS = (
    "life",
    "es_local_small",
    "evasion_local_small",
    "armour_local_small",
    "es_global",
    "life_pct_ng",
    "es_pct_ng",
)


def grown_riven_bounds(base):
    from catalog import BASE_TAGS

    tags = BASE_TAGS.get(base, set())
    bounds = collections.defaultdict(list)
    for mid in GROWN_RIVEN_OCR_IDS:
        original = AFFIX_DEFS.get(mid, {})
        riven = AFFIX_DEFS.get("riven95_" + mid, {})
        if not tags.intersection(original.get("BaseTags", ())) or tags.intersection(
            original.get("ExcludeTags", ())
        ):
            continue
        name = search_template(label("", "riven95_" + mid))
        ranks = riven.get("Tiers", ())
        if name and len(ranks) == 1 and isinstance(ranks[0].get("Max"), (int, float)):
            bounds[name].append(ranks[0]["Max"])
    return {name: max(values) for name, values in bounds.items()}


def over_riven_bound(name, values, bounds):
    return name in bounds and len(values) == 1 and float(values[0]) > bounds[name]


def exact_grown_riven_roll(text, bounds):
    # No OCR repair of digits, missing words, glued words, or partial matches
    # when the observed value is outside the static catalogue tier.
    text = text.strip().lower().removeprefix("+")
    text = re.sub(r"\s+", " ", text)
    for name in bounds:
        pattern = roll_pattern(name, PLURAL_TEMPLATES.get(name, name), False)
        result = pattern.fullmatch(text) if pattern else None
        if result:
            values = tuple(v.replace(",", ".") for v in result.groups())
            if re.fullmatch(r"[1-9][0-9]*", values[0]) and over_riven_bound(
                name, values, bounds
            ):
                return name, values
    return None


def recover_badged_rolls(image, left, stop, tier_marks, explicit, *, excluded=()):
    """Read the badge row independently when the main pass missed its T0 roll."""
    for y in sorted({round(y) for y, tier in tier_marks if tier == "0"}):
        if any(abs(y - mark) <= 6 for mark in excluded):
            continue
        nearby = [line for line in explicit if re.search(r"\bT0\b", line)]
        if len(nearby) == 1 and sum(t == "0" for _, t in tier_marks) == 1:
            known = detected_rolls(nearby, riven_templates())
            if any(
                any(
                    lo <= float(values[0]) <= hi
                    for lo, hi in riven_bounds().get(name, [])
                )
                for name, values in known.items()
            ):
                continue
        x = max(0, int(left) - 2)
        bottom = min(
            int(stop),
            y + 44,
            *([round(h) - 3 for h, _ in tier_marks if h > y + 9] or [image.height]),
        )
        if bottom <= y - 4:
            continue
        tile = image.crop((x, max(0, y - 4), min(image.width, x + 395), bottom))
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / "badge-row.png"
            tile.resize((tile.width * 3, tile.height * 3)).getchannel("R").point(
                lambda v: 255 if v > 155 else 0
            ).save(path)
            words = [
                r["text"] for r in reading_order(recognize(path)) if pos(r["x"]) < 170
            ]
        phrase = re.sub(r"\bT[0O]\b", "", " ".join(words))
        confirmed = detected_rolls([phrase], riven_templates())
        if confirmed and all(
            not riven_bounds().get(name)
            or any(lo <= float(values[0]) <= hi for lo, hi in riven_bounds()[name])
            for name, values in confirmed.items()
        ):
            explicit.insert(0, phrase + " T0")


def item_lines(lines, index, image=None, base="", body_left=None, warnings=None):
    anchor = lines[index]
    left, top = pos(anchor["x"]), pos(anchor["y"])
    if body_left is not None:
        left = body_left
    stop = min(
        (
            pos(s["y"])
            for s in lines
            if -30 <= pos(s["x"]) - left < 65
            and pos(s["y"]) > top
            and norm(s["text"]).startswith(
                (
                    "if equipped",
                    "requires level",
                    "forge potential",
                    "red shards",
                    *(("market",) if base != "dwarven_rune" else ()),
                    "alt compare",
                    "right click set it",
                    "hold alt for details",
                )
            )
        ),
        default=top + 1600,
    )
    if image is not None and "idol" in base:
        # Compact idols can end directly after the last roll, with no footer.
        # The paired gold corner studs mark the bottom of the tooltip.
        pixels = image.convert("RGB").load()

        def gold_corner(x, y):
            r, g, b = pixels[x, y]
            return r >= 205 and 125 <= g <= 195 and b < 110 and r > g > b

        for y in range(max(0, int(top) + 25), min(image.height, int(stop))):
            if any(
                gold_corner(x, y)
                for x in range(max(0, int(left) - 25), min(image.width, int(left) - 9))
            ) and any(
                gold_corner(x, y)
                for x in range(
                    max(0, int(left) + 260), min(image.width, int(left) + 430)
                )
            ):
                stop = y
                break
    tier_marks = []
    exact_t0_marks = []
    for line in lines:
        if not (
            top < pos(line["y"]) < stop and left + 120 < pos(line["x"]) < left + 475
        ):
            continue
        match = re.match(r"^(?:T|1)([0-9IlL])\s*(?:\[|$)", line["text"], re.IGNORECASE)
        if match:
            tier_marks.append((pos(line["y"]), match[1] if match[1].isdigit() else "1"))
            if match[0].upper().startswith("T0"):
                exact_t0_marks.append(pos(line["y"]))
    if image is not None:
        badges = read_badges(image, left, top, stop, recognize, pos)
        tier_marks.extend(badges)
        exact_t0_marks.extend(y for y, tier in badges if tier == "0")
    explicit = []
    implicit = []
    body = []
    intrinsic = {norm(v): v for v in BASE_IMPLICITS.get(base, [])}
    for s in reading_order(lines):
        x, y = pos(s["x"]), pos(s["y"])
        if not (top < y < stop and -35 <= x - left <= 110):
            continue
        if base == "dwarven_rune" and norm(s["text"]).startswith("market "):
            continue
        text = re.sub(r"\bofyour\b", "of your", s["text"], flags=re.IGNORECASE)
        text = re.sub(r"\bT[IlL](?=\s*\[)", "T1", text)
        text = re.sub(r"\bi\s+ncreased\b", "increased", text, flags=re.IGNORECASE)
        annotation = re.match(r"^(?:T|1)([0-9OIl])\s*\[", text, re.IGNORECASE)
        if annotation and annotation[1].upper() in ("0", "O") and image is not None:
            # A roll can wrap above its tier. Keep a complete first pass and
            # stop the recovery crop at the preceding tier to isolate this affix.
            start = len(explicit)
            while start and not re.search(r"\bT\d\b", explicit[start - 1]):
                start -= 1
            templates = riven_templates()
            if not detected_rolls(explicit[start:], templates):
                crop_top = max(int(top), int(y) - 90)
                for earlier in lines:
                    ey = pos(earlier["y"])
                    if (
                        crop_top < ey < y - 19
                        and -35 <= pos(earlier["x"]) - left < 475
                        and re.match(
                            r"^(?:T|1)[0-9OIl]\s*\[", earlier["text"], re.IGNORECASE
                        )
                    ):
                        crop_top = int(ey) + 16
                strip = image.crop(
                    (int(x) - 3, crop_top, min(image.width, int(x) + 385), int(y) - 2)
                )
                with tempfile.TemporaryDirectory() as tmp:
                    file = pathlib.Path(tmp) / "riven.png"
                    strip.resize((strip.width * 3, strip.height * 3)).getchannel(
                        "R"
                    ).point(lambda v: 255 if v > 160 else 0).save(file)
                    recovered = [row["text"] for row in reading_order(recognize(file))]
                if detected_rolls(recovered, templates):
                    explicit.extend(recovered)
        if annotation and explicit:
            rank = (
                annotation[1]
                .upper()
                .replace("O", "0")
                .replace("I", "1")
                .replace("L", "1")
            )
            explicit[-1] += (
                " T" + rank + " " + text[text.find("[") : text.find("]") + 1]
            )
            continue
        blue = False
        if image is not None:
            region = image.crop((int(x), int(y), int(x) + 155, int(y) + 16)).convert(
                "RGB"
            )
            marker = image.crop(
                (max(0, int(x) - 28), int(y) - 1, int(x), int(y) + 15)
            ).convert("RGB")
            blue = sum(
                b > 125 and b > r * 1.18 and b > g * 1.06
                for r, g, b in region.getdata()
            ) > 18 and (
                text.lstrip().startswith(("•", "♦", "◆"))
                or sum(
                    b > 115 and b > r * 1.18 and b > g * 1.04
                    for r, g, b in marker.getdata()
                )
                >= 3
            )
        if (
            image is not None
            and re.match(r"^to\s", text, re.IGNORECASE)
            and x > left + 35
        ):
            # Recover a coloured number omitted by Windows OCR.
            strip = image.crop(
                (
                    int(left) - 5,
                    int(y) - 11,
                    min(image.width, int(left) + 440),
                    int(y) + 21,
                )
            ).convert("RGB")
            with tempfile.TemporaryDirectory() as tmp:
                file = pathlib.Path(tmp) / "roll.png"
                strip.resize((strip.width * 2, strip.height * 2)).getchannel("R").point(
                    lambda v: 255 if v > 180 else 0
                ).save(file)
                prefix = " ".join(row["text"] for row in recognize(file)).strip()
                number = re.match(
                    r"^([+-]?\d+(?:[.,]\d+)?%?)\s+to\b", prefix, re.IGNORECASE
                )
                if number:
                    text = number[1] + " " + text
        if text.lstrip().startswith(("•", "♦", "◆")) and not any(
            re.search(r"\bT\d\b", v) for v in explicit
        ):
            blue = True
        canonical = norm(text)
        if canonical not in intrinsic:
            for candidate, original_text in intrinsic.items():
                pattern = r"\s+".join(map(re.escape, candidate.split()))
                if re.fullmatch(split_word_pattern(pattern), canonical):
                    canonical = candidate
                    text = original_text
                    break
        if canonical in intrinsic and not any(
            re.search(r"\bT\d\b", v) for v in explicit
        ):
            blue = True
        if base == "dwarven_rune":
            # Rune affixes and the implicit share the same blue lettering.
            blue = canonical in intrinsic
        if blue:
            intrinsic.pop(canonical, None)
        if not blue and not re.search(r"\bT\d\b", text):
            closest = min(tier_marks, key=lambda pair: abs(pair[0] - y), default=None)
            if closest and abs(closest[0] - y) <= 8:
                text += " T" + closest[1]
        if not blue:
            body.append((y, text))
        (implicit if blue else explicit).append(text)
    if image is not None:
        grown = grown_riven_bounds(base)
        marks = {}
        primary = detected_rolls(explicit, riven_templates(), marks)
        for text in compact_riven_lines(image, left, top, stop):
            labels = detected_rolls([text], riven_templates())
            if any(
                (
                    marks.get(label, [""])[0] != "T0"
                    or (
                        len(primary[label][0]) > len(values[0])
                        and primary[label][0].endswith(values[0])
                    )
                )
                and not over_riven_bound(label, values, grown)
                and not over_riven_bound(label, primary.get(label, ()), grown)
                for label, values in labels.items()
            ):
                explicit.insert(0, text)

        def has_grown_roll(matches):
            return any(
                over_riven_bound(name, values, grown)
                for name, values in matches.items()
            )

        potential_rows = [
            y
            for y, text in body
            if grown and has_grown_roll(detected_rolls([text], grown))
        ]
        grown_mark_rows = {
            y
            for y, tier in tier_marks
            if tier == "0" and any(abs(y - yy) <= 8 for yy in potential_rows)
        }
        recover_badged_rolls(
            image, left, stop, tier_marks, explicit, excluded=grown_mark_rows
        )
        if warnings is not None:
            from catalog import BASE_FILTERS, search_template

            labels = {search_template(v) for v in LABEL.values() if v}
            local = local_defence_labels(BASE_FILTERS.get(base, ["", []])[1])
            labels.update(local)

            def parse(text):
                return detected_rolls([text], labels) if text else {}

            def valid(name, values, tier):
                for mid, entry in AFFIX_DEFS.items():
                    riven = mid.startswith("riven95_")
                    if riven != (tier == "0"):
                        continue
                    if search_template(label("", mid)) != name and not (
                        name in local and mid.removeprefix("riven95_") == "defence_inc"
                    ):
                        continue
                    ranks = entry.get("Tiers", [])
                    idx = 0 if riven else int(tier) - 1
                    if 0 <= idx < len(ranks):
                        r = ranks[idx]
                        bounds = [(r.get("Min"), r.get("Max"))]
                        if "Min2" in r:
                            bounds.append((r["Min2"], r.get("Max2")))
                        if len(values) == len(bounds) and all(
                            lo is not None and hi is not None and lo <= float(v) <= hi
                            for v, (lo, hi) in zip(values, bounds)
                        ):
                            return True
                return False

            verified, missing = verify_badges(
                image,
                left,
                stop,
                [(y, t) for y, t in tier_marks if top < y < stop],
                body,
                recognize,
                parse,
                pos,
                valid,
                grown_candidate=has_grown_roll,
                exact_grown=lambda text: exact_grown_riven_roll(text, grown),
                exact_t0_marks=exact_t0_marks,
            )
            explicit[:0] = verified
            warnings.extend(missing)
    return explicit, implicit


def label(uid, mid):
    if mid.startswith("unique:") and uid in UNIQUE:
        index = mid.partition(":")[2]
        if not index.isdecimal():
            return ""
        i = int(index)
        if i < len(UNIQUE[uid][2]):
            return UNIQUE[uid][2][i]
    return LABEL.get(mid, LABEL.get(mid.removeprefix("riven95_"), ""))


def fold_ocr(text):
    return "".join(
        c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)
    )


def local_defence_labels(defences):
    names = [
        name
        for key, name in (
            ("Armour", "Armour"),
            ("Evasion", "Evasion"),
            ("EnergyShield", "Energy Shield"),
        )
        if key in defences
    ]
    labels = {
        "X% increased " + ("Evasion Rating" if name == "Evasion" else name)
        for name in names
    }
    if len(names) > 1:
        labels.add("X% increased " + " and ".join(names))
    return labels


@lru_cache(maxsize=1)
def riven_templates():
    from catalog import BASE_FILTERS

    labels = {label("", key) for key in AFFIX_DEFS if key.startswith("riven95_")}
    for defences in {tuple(entry[1]) for entry in BASE_FILTERS.values()}:
        labels.update(local_defence_labels(defences))
    return labels


@lru_cache(maxsize=1)
def catalog_word_pairs():
    names = [
        *LABEL.values(),
        *(name for unique in UNIQUE.values() for name in unique[2]),
    ]
    names.extend(line for lines in BASE_IMPLICITS.values() for line in lines)
    pairs = set()
    for name in names:
        pairs.update(re.findall(r"(?=\b([a-z]+)[ \t]+([a-z]+)\b)", name.lower()))
    return pairs


@lru_cache(maxsize=4096)
def split_word_pattern(pattern):
    def allow_internal_spaces(match):
        word = match[0]
        if not word.isalpha() or len(word) < 2:
            return word
        # A known two-word phrase must retain its meaning, e.g. "on hit".
        protected = [
            re.escape(word[:i]) + r"[ \t]+" + re.escape(word[i:]) + r"\b"
            for i in range(1, len(word))
            if (word[:i], word[i:]) in catalog_word_pairs()
        ]
        guard = "(?!" + "|".join(protected) + ")" if protected else ""
        return guard + r"[ \t]*".join(word)

    # Keep regex escapes, number captures and named boundaries intact.
    return re.sub(r"\\.|\[[^\]]*\]|[a-z]+", allow_internal_spaces, pattern)


@lru_cache(maxsize=4096)
def roll_pattern(name, display, ocr):
    numbers = (
        r"([+-]?[0-9oil]+(?:[.,][0-9oil]+)?)" if ocr else r"([+-]?\d+(?:[.,]\d+)?)"
    )
    plural = re.search(
        r"\{n\}\|plural\(one=(\w+),other=(\w+)\)", display, re.IGNORECASE
    )
    if plural:
        display = (
            display[: plural.start()] + "pluralword" + display[plural.end() :]
        ).partition(" (")[0]
    template = re.sub(r"(?<!\d)[.,]|[.,](?!\d)", " ", display.lower())
    template = re.sub(r"[^a-z0-9., ]", " ", template)
    tokens = template.split()
    if not any(t in ("x", "y") for t in tokens):
        return None
    pattern = (
        r"(?<!\w)"
        + r"\s+".join(numbers if t in ("x", "y") else re.escape(t) for t in tokens)
        + r"\b"
    )
    if plural:
        singular, multiple = (re.escape(word.lower()) for word in plural.groups())
        pattern = pattern.replace("pluralword", f"(?:{singular}|{multiple})")
    if tokens[:4] == ["adds", "x", "to", "y"]:
        if tokens[-2:] == ["attack", "damage"]:
            pattern = pattern.replace(
                r"attack\s+damage", r"(?:attack\s+damage|damage\s+to\s+attacks)"
            )
        elif tokens[-1] == "damage":
            pattern += r"(?!\s+to\s+attacks\b)"
    if name.startswith("+X Afterimages on Melee Attacks"):
        pattern = r"(?<!\w)" + numbers + r"\s+afterimages?\s+on\s+melee\s+attacks\b"
    # The compact idol tooltip omits the skill explanation and minion cap.
    if name.startswith("+X to maximum Skeleton Warriors ("):
        pattern = r"(?<!\w)" + numbers + r"\s+to\s+maximum\s+skeleton\s+warriors\b"
    if name.startswith(
        ("+X to maximum Traps for each Trap skill (", "+X to maximum Traps (shared by")
    ):
        # The same idol affix has a shorter, differently worded pre-102 tooltip.
        pattern = (
            r"(?<!\w)" + numbers + r"\s+to\s+maximum\s+traps\s+"
            r"(?:for\s+each\s+trap\s+skill|shared\s+by\s+all\s+your\s+trap\s+skills)\b"
        )
    return re.compile(pattern)


def matches_catalog_affix(base, line):
    """Strict whole-line evidence for recovery, not the permissive OCR matcher."""
    from catalog import BASE_FILTERS, BASE_TAGS

    tags = BASE_TAGS.get(base)
    if not tags or len(line) > 400:
        return False
    line = re.sub(r"\s+[\u00b7\u2022]\s+adds\s*$", "", " ".join(line.split()))
    qualifier = " (this item only)"
    local_only = line.casefold().endswith(qualifier)
    if local_only:
        line = line[: -len(qualifier)]
    defences = BASE_FILTERS.get(base, ["", []])[1]
    for mid, raw in LABEL.items():
        key = mid.removeprefix("riven95_")
        if local_only and key not in {"es_local", "es_local_small"}:
            continue
        definition = AFFIX_DEFS.get(key, {})
        required = set(definition.get("BaseTags", []))
        if (
            not definition
            or not required & tags
            or set(definition.get("ExcludeTags", [])) & tags
        ):
            continue
        templates = {" ".join(raw.split())}
        # Local defence rolls export the base's displayed defence, while the
        # catalogue and listings use a common generic affix identifier.
        if key == "defence_inc":
            templates.update(local_defence_labels(defences))
        for template in templates:
            if not re.search(r"\b[XY]\b", template) or "{" in template:
                continue
            pattern = re.sub(
                r"\b[XY]\b", lambda _: r"[+-]?\d+(?:[.,]\d+)?", re.escape(template)
            )
            if re.fullmatch(pattern, line, re.IGNORECASE):
                return True
    return False


def detected_rolls(lines, available, tiers=None, origins=None, *, ocr=True):
    # Collapse wrapped lines after removing the tier annotation and its ranges.
    clean = []
    offsets = []
    length = 0
    for raw in lines:
        line = re.split(r"\bT[0-9]\b|\[", raw, maxsplit=1)[0]
        line = re.sub(r"(\d)0/0(?=\s)", r"\1%", line)
        line = re.sub(
            r"\b(\d+)% reduced maximum Life\b",
            r"-\1% increased maximum Life",
            line,
            flags=re.IGNORECASE,
        )
        if not ocr:
            reduced = re.match(
                r"^(\d+(?:\.\d+)?)% reduced (.+?)(?=\s+\(|\s+·|$)", line, re.IGNORECASE
            )
            if (
                reduced
                and "X% increased " + reduced[2] in available
                and "X% reduced " + reduced[2] not in available
            ):
                line = f"-{reduced[1]}% increased {reduced[2]}" + line[reduced.end() :]
        line = (fold_ocr(line) if ocr else line).lower().replace("+", " ")
        line = re.sub(r"(?<=[a-z])-(?=[a-z])", " ", line)
        line = re.sub(r"\bdarnage\b", "damage", line)
        line = re.sub(r"(?<!\d)[.,]|[.,](?!\d)", " ", line)
        line = re.sub(r"[^a-z0-9., -]", " ", line).strip()
        offsets.append(length)
        clean.append(line)
        length += len(line) + 1
    text = "\n".join(clean)
    # Windows OCR can render a numeric roll such as 10 as IO. Interpret
    # lookalikes only where the catalogue explicitly expects a number.
    digits = str.maketrans({"i": "1", "l": "1", "o": "0", ",": "."})
    results = {}
    for name in available:
        compiled = roll_pattern(name, PLURAL_TEMPLATES.get(name, name), ocr)
        if compiled is None:
            continue
        matched = compiled.search(text)
        if not matched and ocr:
            matched = re.search(split_word_pattern(compiled.pattern), text)
        if matched:
            if tiers is not None:
                start = bisect_right(offsets, matched.start()) - 1
                end = bisect_right(offsets, matched.end() - 1) - 1
                if origins is not None:
                    for raw in lines[start : end + 1]:
                        vow = re.search(
                            r"\bVow\s+([1-9])\s*[·•|:-]?\s*(?:T[0-9]\b|\d+(?:\.\d+)?%\))",
                            raw,
                            re.IGNORECASE,
                        )
                        if vow:
                            origins[name] = "Vow " + vow[1]
                        elif re.search(r"\(Oathsworn\)", raw, re.IGNORECASE):
                            origins[name] = "Oathsworn"
                        elif re.search(
                            r"\bCrafted\s*(?:[·•|:-]\s*)?(?:T[0-9])?\s*\)?\s*$",
                            raw,
                            re.IGNORECASE,
                        ):
                            origins[name] = "Crafted"
                for raw in lines[start : end + 1]:
                    mark = re.search(r"\bT([0-9])\b", raw, re.IGNORECASE)
                    if mark:
                        observed = re.search(
                            r"\[(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\]",
                            raw[mark.end() :],
                        )
                        tiers[name] = (
                            "T" + mark[1],
                            "–".join(observed.groups()) if observed else "",
                        )
                        break
            results[name] = [v.translate(digits) for v in matched.groups()]
    return results


def within(mods, ids, lo, hi, axis):
    return any(k in mods and lo <= mods[k][axis] <= hi for k in ids)


def foreground_game(hwnd=None):
    if hwnd is None:
        hwnd = user.GetForegroundWindow()
    s = ctypes.create_unicode_buffer(512)
    user.GetWindowTextW(hwnd, s, len(s))
    return s.value.strip().casefold() == "broken oath"


capture_binding = "Ctrl+D"
capture_overlay = 0


def capture_foreground():
    return foreground_game() or (
        capture_overlay and user.GetForegroundWindow() == capture_overlay
    )


def hotkeys(events, stop, request_capture):
    registered = False
    msg = wintypes.MSG()
    failure = False
    last_key = None
    try:
        while not stop.wait(0.035):
            key = capture_binding
            if last_key != key:
                if registered:
                    user.UnregisterHotKey(None, 71)
                    registered = False
                last_key = key
                failure = False
            wanted = key and capture_foreground()
            if wanted and not registered:
                parts = key.split("+")
                vk = (
                    111 + int(parts[-1][1:])
                    if parts[-1].startswith("F") and len(parts[-1]) > 1
                    else ord(parts[-1])
                )
                flags = sum({"Alt": 1, "Ctrl": 2, "Shift": 4}[m] for m in parts[:-1])
                registered = bool(user.RegisterHotKey(None, 71, 0x4000 | flags, vk))
                if not registered and not failure:
                    events.put(
                        (
                            "status",
                            f"{key} занят другим приложением.",
                        )
                    )
                failure = not registered
            if registered and not wanted:
                user.UnregisterHotKey(None, 71)
                registered = False
            while user.PeekMessageW(ctypes.byref(msg), None, 0x312, 0x312, 1):
                if capture_foreground():
                    request_capture()
    finally:
        if registered:
            user.UnregisterHotKey(None, 71)


refresh_catalog_caches()
