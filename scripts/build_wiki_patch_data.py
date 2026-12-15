"""Reproduce a checked subset of Wiki changes from exact official Broken Oath archives.

Usage: python scripts/build_wiki_patch_data.py --from-build 102 --to-build 103 --out patch-data-v1.json
The archives identify builds, not a particular hotfix or verified runtime behavior.
"""

import argparse
import json
import math
import re
import subprocess
import time
import unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

API = "https://api.playbrokenoath.com/v1/static"
LIMIT = 8 * 1024 * 1024
MAX_CHANGES = 200
MAX_BYTES = 256 * 1024
TRIGGER_PARAMETERS = {"Count", "Delay", "Pct", "Radius"}
PROSE_FIELDS = {"Description", "Text", "Vow"}
NUMERIC_TAG = re.compile(r"[+-]?[0-9]{1,14}(?:\.[0-9]{1,14})?")
TABLES = {
    "skills": ("skills.json", "skills"),
    "late2": ("late2.json", "skills"),
    "supports": ("supports.json", "supports"),
    "passives": ("passive_tree.json", "nodes"),
    "oath_masteries": ("oath_masteries.json", "Masteries"),
}
SKILL_FIELDS = (
    "Description",
    "Effectiveness",
    "EffectivenessEarly",
    "EffectivenessEarlyHold",
    "EffectivenessEarlyFull",
    "EffectivenessLate",
    "EffectivenessLateFrom",
    "EffectivenessLateAt",
    "ManaCost",
    "Cooldown",
    "CooldownLate",
    "CooldownLateAt",
    "MinCooldown",
    "CastTime",
    "ActionSpeed",
    "SpellMin",
    "SpellMax",
    "SpellGrowth",
    "Chains",
    "Pierce",
    "Projectiles",
    "ConvertShare",
)


def archive_url(build):
    return f"{API}/b{build}/game_data/"


def read_document(url, cap):
    # Bound decoded bytes as well as the CDN's transfer size. Retry only curl's
    # HTTP or transient network failures, never a structurally invalid response.
    command = [
        "curl",
        "--fail",
        "--silent",
        "--show-error",
        "--compressed",
        "--proto",
        "=https",
        "--connect-timeout",
        "8",
        "--max-time",
        "25",
        "--max-filesize",
        str(cap),
        url,
    ]
    for attempt in range(3):
        with subprocess.Popen(command, stdout=subprocess.PIPE) as process:
            raw = process.stdout.read(cap + 1)
            if len(raw) > cap:
                process.kill()
                raise ValueError(f"{url} exceeds the JSON size limit")
            status = process.wait()
        if status == 0:
            return json.loads(raw)
        # Keep each attempt in a separate buffer so a partial response from
        # a timed-out transfer can never be joined to the successful result.
        if status not in {5, 6, 7, 18, 22, 28, 52, 55, 56, 92} or attempt == 2:
            raise ValueError(f"Official archive source is unavailable: {url}")
        time.sleep(2**attempt)


def read_archive(build, filename):
    return read_document(archive_url(build) + filename, LIMIT)


def index_rows(rows):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Missing or empty archive table")
    index = {}
    for row in rows:
        raw_id = row["Id"]
        if not isinstance(raw_id, str) or not raw_id or raw_id in index:
            raise ValueError("Invalid or duplicate archive identity")
        index[raw_id] = row
    return index


def bounded_text(value, limit):
    return (
        isinstance(value, str)
        and len(value) <= limit
        and not any(unicodedata.category(char) in {"Cc", "Cf", "Cs"} for char in value)
        and len(value.encode("utf-16-le")) // 2 <= limit
    )


def comparable(value):
    return (
        bounded_text(value, 600)
        or type(value) in (bool, int)
        or (type(value) is float and math.isfinite(value))
    )


def equivalent(a, b):
    if type(a) in (int, float) and type(b) in (int, float):
        return math.isclose(a, b, rel_tol=1e-12, abs_tol=0.0)
    return type(a) is type(b) and a == b


def field_diff(left, right, fields):
    for field in fields:
        a, b = left.get(field), right.get(field)
        if field in PROSE_FIELDS:
            a = " ".join(a.split()) if isinstance(a, str) else a
            b = " ".join(b.split()) if isinstance(b, str) else b
        if comparable(a) and comparable(b) and not equivalent(a, b):
            yield field, a, b


def minion_diff(left, right, from_build):
    old, new = left.get("Minion"), right.get("Minion")
    if not isinstance(old, dict) or not isinstance(new, dict):
        return
    yield from field_diff(old, new, ("LevelDamage",))
    # Keep historical exports through 114 stable. Interpret the extra fields
    # only for direct minion summons, not on-hit spawns or Grave Call.
    if from_build < 114:
        return
    for skill in (left, right):
        tags = skill.get("Tags")
        if (
            skill.get("Delivery") != "Summon"
            or not isinstance(tags, list)
            or "Minion" not in tags
        ):
            return
    for field, a, b in field_diff(old, new, ("Count", "DamageMult", "AttackEvery")):
        types = (int,) if field == "Count" else (int, float)
        if all(type(value) in types and value > 0 for value in (a, b)):
            yield field, a, b


def trigger_parts(tags):
    identity, parameters = [], {}
    for tag in tags:
        key, sep, value = tag.partition("=")
        if sep and key in TRIGGER_PARAMETERS and NUMERIC_TAG.fullmatch(value):
            if key in parameters:
                return tuple(sorted(tags)), {}
            parameters[key] = float(value) if "." in value else int(value)
        else:
            identity.append(tag)
    # Include parameter names, not values, in the match signature. A missing
    # parameter is a different definition, not an implied engine default.
    return tuple(sorted([*identity, *(key + "=" for key in parameters)])), parameters


def keyed_mods(record):
    keys = []
    for mod in record.get("Mods", []):
        stat, mode, tags = mod["Stat"], mod["Mode"], mod["Tags"]
        identity, parameters = (
            trigger_parts(tags) if mode == "Trigger" else (tuple(sorted(tags)), {})
        )
        keys.append(((stat, mode, identity), (mod, parameters)))
    counts = Counter(key for key, _ in keys)
    # The archive has no modifier IDs. Never pair duplicate signatures by position.
    return {key: pair for key, pair in keys if counts[key] == 1}


def modifier_diff(left, right):
    a, b = keyed_mods(left), keyed_mods(right)
    for stat, mode, tags in sorted(a.keys() & b.keys()):
        key = stat, mode, tags
        signature = ",".join((stat, mode, *tags))
        old, old_params = a[key]
        new, new_params = b[key]
        # Trigger Value2 can encode a runtime default; report only documented
        # named parameters and the paired archive text, not its inferred behavior.
        values = ("Value",) if mode == "Trigger" else ("Value", "Value2")
        for field, before, after in field_diff(old, new, values):
            yield f"Mods[{signature}].{field}", before, after
        for field, before, after in field_diff(
            old_params, new_params, sorted(old_params)
        ):
            yield f"Mods[{signature}].Tags.{field}", before, after


def oath_index(masteries):
    # One overtly identical Oath can appear under multiple masteries. A divergent
    # ID does not have a safe global match, so exclude it from the comparison.
    index, ambiguous = {}, set()
    for mastery in masteries.values():
        for key, row in (
            index_rows(mastery["Oaths"]) if mastery["Oaths"] else {}
        ).items():
            mods = tuple(
                sorted(
                    json.dumps({**mod, "Tags": sorted(mod["Tags"])}, sort_keys=True)
                    for mod in row.get("Mods", [])
                )
            )
            fields = (row.get("Name"), row.get("Text"), row.get("Vow"), mods)
            previous = index.setdefault(key, (fields, row))[0]
            if previous != fields:
                ambiguous.add(key)
    return {key: pair[1] for key, pair in index.items() if key not in ambiguous}


def endpoint(build, fetch):
    data = {}
    for table, (filename, group) in TABLES.items():
        rows = fetch(build, filename)[group]
        if table == "late2":
            if not isinstance(rows, dict) or not rows:
                raise ValueError("Missing or empty late2 archive map")
        else:
            rows = index_rows(rows)
        data[table] = rows
    return data


def comparison(from_build, to_build, *, fetch=read_archive, limit=MAX_CHANGES):
    if (
        type(from_build) is not int
        or type(to_build) is not int
        or not 0 < from_build < to_build < 1_000_000
    ):
        raise ValueError("Use positive game build numbers, oldest first")
    if type(limit) is not int or not 1 <= limit <= MAX_CHANGES:
        raise ValueError(f"Use a change limit between 1 and {MAX_CHANGES}")

    if fetch is read_archive:
        with ThreadPoolExecutor(max_workers=2) as pool:
            old, new = pool.map(
                lambda number: endpoint(number, fetch), (from_build, to_build)
            )
    else:
        old, new = endpoint(from_build, fetch), endpoint(to_build, fetch)
    changes, total, byte_budget = [], 0, MAX_BYTES - 2048

    def add(table, identity, name, differences):
        nonlocal total, byte_budget
        if not (bounded_text(identity, 160) and identity.strip()):
            return
        for field, before, after in differences:
            if not bounded_text(field, 200) or not field.strip():
                continue
            total += 1
            if len(changes) == limit:
                continue
            entry = {
                "table": "skills" if table == "late2" else table,
                "file": TABLES[table][0],
                "id": identity,
                "field": field,
                "before": before,
                "after": after,
            }
            if bounded_text(name, 240) and name.strip():
                entry["name"] = name
            row_size = len(json_bytes(entry)) + 1
            if row_size > byte_budget:
                byte_budget = 0  # Keep a deterministic prefix.
                continue
            byte_budget -= row_size
            changes.append(entry)

    for table in TABLES:
        left, right = old[table], new[table]
        if table == "oath_masteries":
            left, right = oath_index(left), oath_index(right)
        for key in sorted(left.keys() & right.keys()):
            a, b = left[key], right[key]
            if table == "skills":
                add(table, key, b.get("Name"), field_diff(a, b, SKILL_FIELDS))
                add(
                    table,
                    key,
                    b.get("Name"),
                    (
                        (f"Minion.{field}", before, after)
                        for field, before, after in minion_diff(a, b, from_build)
                    ),
                )
            elif table == "late2":
                # These parameters are mirrored in skills.json; use one source only.
                names = new["skills"].get(key, {})
                add(
                    table,
                    key,
                    names.get("Name"),
                    field_diff(a, b, ("From", "At", "Mult")),
                )
            else:
                fields = {
                    "supports": ("Description", "ManaMultiplier"),
                    "passives": ("Text",),
                    "oath_masteries": ("Text", "Vow"),
                }[table]
                add(table, key, b.get("Name"), modifier_diff(a, b))
                add(table, key, b.get("Name"), field_diff(a, b, fields))
    return {
        "schema": "patch-data-v1",
        "source": "official-game-archive",
        "from": {"build": from_build, "url": archive_url(from_build), "hotfix": None},
        "to": {"build": to_build, "url": archive_url(to_build), "hotfix": None},
        "granularity": "archive-endpoints",
        "changes": changes,
        "totalChanges": total,
        "truncated": total > len(changes),
    }


def json_bytes(data):
    return (
        json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        + "\n"
    ).encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from-build", type=int, required=True)
    parser.add_argument("--to-build", type=int, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        artifact = comparison(args.from_build, args.to_build)
        args.out.write_bytes(json_bytes(artifact))
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.exit(1, f"Could not compare official archives: {error}\n")


if __name__ == "__main__":
    main()
