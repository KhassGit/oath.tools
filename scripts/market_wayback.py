"""Public, anonymous ask observations built from the already-verified market capture."""

import datetime as dt
import json
import re

WINDOW = dt.timedelta(hours=48)
DAYS = 30
MAX_LOTS = 10000
MAX_BYTES = 2 * 1024 * 1024
TOKEN = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,119}")
STAMP = re.compile(r"\d{8}T\d{12}Z")
MAX_AMOUNT = 2**53 - 1


def token(value):
    return isinstance(value, str) and TOKEN.fullmatch(value)


def integer(value, minimum=0):
    return type(value) is int and minimum <= value <= MAX_AMOUNT


def time_or_none(value):
    try:
        time = dt.datetime.fromisoformat(value)
        return (
            time.astimezone(dt.UTC).isoformat()
            if time.utcoffset() is not None
            else None
        )
    except (ValueError, TypeError, OverflowError):
        return None


def lot(row):
    """Allowlist, not a redacted copy: no seller, friend code, ID, or raw item."""
    base, unique, rarity = row.get("base"), row.get("unique") or "", row.get("rarity")
    slot = row.get("slot") or ""
    if not (token(base) and (not unique or token(unique)) and token(rarity)):
        return None
    if slot and not token(slot):
        return None
    count, level = row["item"].get("count", 1), row.get("item_level")
    if not integer(count):
        return None
    resources = row.get("price_resources") or {}
    gold = row.get("price_gold")
    if not isinstance(resources, dict) or not integer(gold):
        return None
    if any(not token(k) or not integer(v) for k, v in resources.items()):
        return None
    prices = {k: v for k, v in resources.items() if v}
    if gold:
        prices["gold"] = gold
    if not prices:
        return None
    return [
        base.lower(),
        unique.lower(),
        rarity,
        slot,
        max(1, count),
        level if integer(level) else None,
        time_or_none(row.get("listed_at")),
        dict(sorted(prices.items())),
    ]


def utc_hour(time):
    return time.replace(minute=0, second=0, microsecond=0)


def retain(records, stamp):
    """Keep recent hourly observations, then the latest observed time on each UTC day."""
    cutoff = stamp.date() - dt.timedelta(days=DAYS - 1)
    kept = {}
    recent_dates = set()
    for time in sorted(records, reverse=True):
        if time.date() < cutoff:
            break
        if stamp - time < WINDOW:
            recent_dates.add(time.date())
            bucket = utc_hour(time)
        elif time.date() not in recent_dates:
            bucket = time.date()
        else:
            continue
        kept.setdefault(bucket, records[time])
    return list(kept.values())


def encode(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=True) + "\n"


def record_wayback(folder, league, observed_at, index, listings):
    """Keep bounded observations after validating a complete source capture."""
    root = folder / "wayback-v1"
    metadata_file = root / "index.json"
    try:
        known = json.loads(metadata_file.read_bytes())
        if known.get("schema") != 1 or known.get("league") != league:
            return False
    except FileNotFoundError:
        known = {"schema": 1, "league": league, "snapshots": []}
    except (ValueError, TypeError, AttributeError):
        return False

    stamp = observed_at.astimezone(dt.UTC)
    recent = {}
    try:
        for record in known["snapshots"]:
            time = dt.datetime.fromisoformat(record["time"]).astimezone(dt.UTC)
            if not STAMP.fullmatch(record["key"]):
                return False
            if time > stamp:
                return False
            recent[time] = record
    except (KeyError, ValueError, TypeError, AttributeError):
        return False

    if stamp in recent:
        return True
    rows = [value for row in listings.values() if (value := lot(row)) is not None]
    key = stamp.strftime("%Y%m%dT%H%M%S%fZ")
    # Keep duplicate visible asks; do not insert identifiers to distinguish them.
    rows.sort(key=encode)
    if len(rows) > MAX_LOTS:
        return False
    entry = {
        "key": key,
        "time": stamp.isoformat(),
        "capped": index["capped"],
        "count": len(rows),
        "omitted": len(listings) - len(rows),
    }
    encoded = encode({"schema": 1, "league": league, **entry, "rows": rows})
    if len(encoded.encode("ascii")) > MAX_BYTES:
        return False
    root.mkdir(parents=True, exist_ok=True)
    (root / f"{key}.json").write_text(encoded, encoding="utf-8")
    recent[stamp] = entry
    known["snapshots"] = retain(recent, stamp)
    metadata_file.write_text(encode(known), encoding="utf-8")
    keep = {entry["key"] for entry in known["snapshots"]}
    for file in root.glob("*.json"):
        if STAMP.fullmatch(file.stem) and file.stem not in keep:
            file.unlink()
    return True
