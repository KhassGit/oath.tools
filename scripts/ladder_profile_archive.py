"""Store only the public fields needed to inspect exact historical builds."""

import hashlib
import json
import math
import pathlib
import re
from datetime import datetime

HASH = re.compile(r"[a-f0-9]{64}\Z")
ID = re.compile(r"[A-Za-z0-9_.:-]{1,160}\Z")
MAX_OBJECT_BYTES = 192 * 1024
MISSING_PER_LEAGUE = 64
MAX_SWORN_OATHS = 128
UNSAFE_MAP_KEYS = frozenset({"__proto__", "constructor", "prototype"})


def number(value):
    return type(value) is int or (type(value) is float and math.isfinite(value))


def text(value):
    return (
        isinstance(value, str)
        and len(value) <= 160
        and not any(ord(char) < 32 or ord(char) == 127 for char in value)
    )


def identifier(value):
    return isinstance(value, str) and ID.fullmatch(value) is not None


def scalars(row, strings=(), numbers=()):
    result = {}
    for key in strings:
        if text(row.get(key)):
            result[key] = row[key]
    for key in numbers:
        if number(row.get(key)):
            result[key] = row[key]
    return result


def sequence(value, max_length, read):
    if not isinstance(value, list) or len(value) > max_length:
        raise ValueError("Invalid public build list")
    return [read(item) for item in value]


def ids(value, bound, *, empty_slots=False):
    def read(item):
        if empty_slots and item == "":
            return item
        if not identifier(item):
            raise ValueError("Invalid build identifier")
        return item

    return sequence(value, bound, read)


def numeric_map(value):
    if not isinstance(value, dict) or len(value) > 256:
        raise ValueError("Invalid public build map")
    return {key: n for key, n in value.items() if identifier(key) and number(n)}


def sworn_oaths(value):
    # This optional map may be absent on older exports. An invalid map
    # must not be presented as complete or discard otherwise valid gear.
    if not isinstance(value, dict) or len(value) > MAX_SWORN_OATHS:
        return None
    if not all(
        identifier(mastery)
        and mastery not in UNSAFE_MAP_KEYS
        and identifier(oath)
        and oath not in UNSAFE_MAP_KEYS
        for mastery, oath in value.items()
    ):
        return None
    return dict(value)


def project_item(row):
    if (
        not isinstance(row, dict)
        or not identifier(row.get("base"))
        or not text(row.get("rarity"))
    ):
        raise ValueError("Missing item identity")
    out = scalars(
        row,
        ("base", "slot", "unique", "rarity"),
        ("item_level", "quality", "forged", "sockets", "gx", "gy", "base_grade"),
    )
    if row.get("runes_hidden") is True:
        out["runes"] = []
        out["runes_hidden"] = True
    else:
        out["runes"] = ids(row.get("runes", []), 48)
    out["affixes"] = sequence(
        row.get("affixes", []),
        48,
        lambda entry: (
            scalars(
                entry,
                ("id", "kind", "type"),
                ("value", "value2", "tier", "roll"),
            )
            | {
                key: entry[key]
                for key in ("crafted", "oath", "vow")
                if type(entry.get(key)) is bool
            }
        ),
    )
    if any(not identifier(entry.get("id")) for entry in out["affixes"]):
        raise ValueError("Missing affix identity")
    return out


def project_skill(row):
    if not isinstance(row, dict) or not identifier(row.get("skill")):
        raise ValueError("Missing skill identity")
    return {
        **scalars(row, ("skill", "conduit_link")),
        # Empty strings mark unoccupied support sockets in the public profile.
        # Keep them in the archived build without admitting empty IDs elsewhere.
        "supports": ids(row.get("supports", []), 48, empty_slots=True),
    }


def equal_time(a, b):
    try:
        aa, bb = datetime.fromisoformat(a), datetime.fromisoformat(b)
        return aa.tzinfo is not None and bb.tzinfo is not None and aa == bb
    except (TypeError, ValueError):
        return False


def project(profile, row, league):
    if (
        profile.get("hero") != row.get("hero")
        or profile.get("league") != league
        or not equal_time(profile.get("updated_at"), row.get("updated_at"))
    ):
        raise ValueError("Profile moved since the ladder snapshot")
    build = profile.get("build")
    if not isinstance(build, dict):
        raise TypeError("No public build")
    asc = build.get("ascendancy") or {}
    oaths = sworn_oaths(build.get("oaths"))
    return {
        "schema": 1,
        "hero": profile["hero"],
        "league": league,
        "updated_at": profile["updated_at"],
        **scalars(profile, numbers=("saved_on_build",)),
        "build": {
            **scalars(build, ("main_skill",), ("tree_version", "bonus_passive_points")),
            "items": sequence(build.get("items"), 100, project_item),
            "skills": sequence(build.get("skills"), 128, project_skill),
            # Empty hotbar slots retain their position in public builds.
            "hotbar": ids(build.get("hotbar", []), 128, empty_slots=True),
            "passive_nodes": ids(build.get("passive_nodes"), 2500),
            "ascendancy": {
                **scalars(asc, ("aspect",), ("tree_version",)),
                "nodes": ids(asc.get("nodes", []), 512),
            },
            "gem_levels": numeric_map(build.get("gem_levels", {})),
            **({"oaths": oaths} if oaths is not None else {}),
            "skill_damage": numeric_map(build.get("skill_damage", {})),
        },
    }


def write_object(folder, value, max_bytes=MAX_OBJECT_BYTES):
    body = json.dumps(
        value,
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode()
    if len(body) > max_bytes:
        raise ValueError("Historical profile exceeds size limit")
    checksum = hashlib.sha256(body).hexdigest()
    directory = pathlib.Path(folder) / "ladder-profiles"
    directory.mkdir(exist_ok=True)
    file = directory / (checksum + ".json")
    # Identical writes are safe, but do not ever read a partially-written object.
    if not file.exists():
        temp = directory / (checksum + ".tmp")
        temp.write_bytes(body)
        temp.replace(file)
    return checksum


def retry_set(rows, previous, budget=MISSING_PER_LEAGUE):
    eligible = [
        row["hero"]
        for row in rows
        if row.get("has_build")
        and row.get("build")
        and (old := previous.get(row["hero"], {})).get("updated_at")
        == row.get("updated_at")
        and "skill_links" in old
        and not old.get("profile_archive")
    ]
    return set(
        sorted(
            eligible, key=lambda hero: (previous[hero].get("archive_attempt", ""), hero)
        )[:budget]
    )


def carry_capture(profile, old):
    for key in ("profile_archive", "archive_attempt", "archive_state"):
        if key in old:
            profile[key] = old[key]
    return profile


def tree_data(raw, build):
    if not isinstance(raw, dict) or type(raw.get("Version")) is not int:
        raise ValueError("Invalid official tree")

    def node(row):
        out = scalars(row, ("Id", "Kind", "Name", "Path", "Price", "Text"), ("X", "Y"))
        if not identifier(out.get("Id")) or "X" not in out or "Y" not in out:
            raise ValueError("Invalid official node")
        out["Links"] = ids(row.get("Links") or [], 128)
        return out

    return {
        "saved_on_build": build,
        "tree_version": raw["Version"],
        "nodes": sequence(raw.get("nodes"), 2500, node),
    }


def matching_tree(archive, snapshot):
    build = snapshot["build"]
    return (
        archive["saved_on_build"] == snapshot.get("saved_on_build")
        and archive["tree_version"] == build.get("tree_version")
        and set(build["passive_nodes"]) <= {node["Id"] for node in archive["nodes"]}
    )
