"""Build one shared SC Trade equipment index from the public ladder."""

import concurrent.futures
import json
import pathlib
import re
import sys
import threading
import time
from urllib.request import urlopen

from ladder_profile_archive import (
    MISSING_PER_LEAGUE,
    carry_capture,
    equal_time,
    matching_tree,
    number,
    project,
    retry_set,
    tree_data,
    write_object,
)

ROOT = (
    "https://clqwoilqnxutwsvdlrth.supabase.co/storage/v1/object/public/public-api/v1/"
)


def read(path):
    for attempt in range(3):
        try:
            with urlopen(ROOT + path, timeout=25) as response:
                return json.load(response)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def exact_profile_time(profile_time, row_time):
    # Python's datetime comparison truncates fractional digits after microseconds.
    # The immutable capture must use the same exact fraction the desktop checks.
    def fraction(value):
        match = re.search(r"[.,](\d+)(?:Z|[+-]\d{2}:?\d{2})$", value, re.IGNORECASE)
        return match.group(1).rstrip("0") if match else ""

    return equal_time(profile_time, row_time) and fraction(profile_time) == fraction(
        row_time
    )


def read_keystone_catalog(league):
    try:
        rows = read(f"meta/{league}.json")["keystones"]
        if not isinstance(rows, list) or not all(
            isinstance(row, dict) and isinstance(row.get("id"), str) and row["id"]
            for row in rows
        ):
            raise ValueError("Invalid keystone catalog")
    except (OSError, KeyError, TypeError, ValueError):
        print(f"::warning::Keystone catalog unavailable for {league}; publishing ranks")
        return None
    return {row["id"] for row in rows}


def ordinary_equipment(build, keystones):
    """Use only the public fields needed by current ranking filters and values."""
    items, skills = build.get("items"), build.get("skills")
    if not isinstance(items, list) or not isinstance(skills, list):
        raise TypeError("Missing public equipment or skills")
    gear_keys = []
    gear_forge = []
    for item in items:
        if not isinstance(item, dict):
            raise TypeError("Invalid public item")
        base, unique, rarity = (
            item.get("base"),
            item.get("unique") or "",
            item.get("rarity"),
        )
        if not (
            isinstance(base, str)
            and base
            and isinstance(unique, str)
            and isinstance(rarity, str)
            and rarity
        ):
            raise ValueError("Invalid public item identity")
        gear_keys.append([base.lower(), unique.lower(), rarity])
        forge = item.get("forged")
        gear_forge.append(
            forge
            if unique and rarity == "Unique" and type(forge) is int and forge in (0, 2)
            else None
        )

    def array(key):
        value = build.get(key)
        return value if isinstance(value, list) else []

    active = {skill for skill in array("hotbar") if isinstance(skill, str) and skill}
    damage = build.get("skill_damage")
    if isinstance(damage, dict):
        active |= {key for key, value in damage.items() if number(value) and value > 0}
    skill_links = {}
    for skill in skills:
        if not isinstance(skill, dict):
            raise TypeError("Invalid public skill")
        key = skill.get("skill")
        if not isinstance(key, str) or not key or key.lower() in {"hidden", "none"}:
            continue
        if active and key not in active:
            continue
        links = skill_links.setdefault(key, set())
        supports = skill.get("supports", [])
        if not isinstance(supports, list):
            raise TypeError("Invalid public supports")
        links.update(
            support
            for support in supports
            if isinstance(support, str)
            and support
            and support.lower() not in {"hidden", "none"}
        )
    return {
        "skill_links": {key: sorted(links) for key, links in skill_links.items()},
        "gear_keys": gear_keys,
        "gear_forge": gear_forge,
        "gems": sorted(set(skill_links) | set().union(*skill_links.values())),
        "bases": sorted({item["base"] for item in items}),
        **(
            {
                "keys": sorted(
                    {node for node in array("passive_nodes") if isinstance(node, str)}
                    & keystones
                )
            }
            if keystones is not None
            else {}
        ),
        "worn": sorted({unique for _, unique, _ in gear_keys if unique}),
    }


def index(folder, league="bt1-sc-trade", *, remember_profile=None):
    file = pathlib.Path(folder) / "ladder.json"
    ladder = read(f"ladder/{league}.json")
    previous = json.loads(file.read_text()) if file.exists() else {}
    cached = {h["hero"]: h for h in previous.get("heroes", [])}

    retry = retry_set(ladder["heroes"], cached)

    keystones = read_keystone_catalog(league)
    if keystones is not None:
        pending = [
            row["hero"]
            for row in ladder["heroes"]
            if row.get("has_build")
            and row.get("build")
            and (old := cached.get(row["hero"], {})).get("build") == row.get("build")
            and old.get("updated_at") == row.get("updated_at")
            and "skill_links" in old
            and "keys" not in old
            and row["hero"] not in retry
        ]
        pending.sort(key=lambda hero: (cached[hero].get("archive_attempt", ""), hero))
        retry.update(pending[: MISSING_PER_LEAGUE - len(retry)])

    tree_cache = {}
    tree_lock = threading.Lock()

    def save_tree(snapshot, *, cached_only=False):
        version = snapshot.get("saved_on_build")
        if type(version) is not int or not 1 <= version <= 1000000:
            return None
        with tree_lock:
            if version not in tree_cache:
                if cached_only or len(tree_cache) >= 8:
                    return None
                try:
                    data = tree_data(
                        read(f"static/b{version}/passive_tree.json"), version
                    )
                    tree_cache[version] = (data, write_object(folder, data, 800 * 1024))
                except (OSError, ValueError, KeyError, TypeError, AttributeError):
                    tree_cache[version] = (None, None)
            data, checksum = tree_cache[version]
        if data and matching_tree(data, snapshot):
            return checksum
        return None

    def capture_profile(profile, hero, *, cached_only=False):
        if not exact_profile_time(profile.get("updated_at"), hero.get("updated_at")):
            raise ValueError("Profile moved since the ladder snapshot")
        snapshot = project(profile, hero, league)
        snapshot["tree_archive"] = save_tree(snapshot, cached_only=cached_only)
        return write_object(folder, snapshot)

    def equipment(hero):
        if not hero.get("has_build") or not hero.get("build"):
            return hero
        old = cached.get(hero["hero"], {})
        unchanged = (
            old.get("updated_at") == hero.get("updated_at")
            and old.get("build") == hero.get("build")
            and "skill_links" in old
        )

        def previous_summary():
            return (
                dict(
                    hero,
                    **{
                        key: old[key]
                        for key in (
                            "worn",
                            "bases",
                            "gems",
                            "keys",
                            "gear_keys",
                            "gear_forge",
                            "skill_links",
                        )
                        if key in old
                    },
                )
                if unchanged
                else dict(hero)
            )

        if unchanged and hero["hero"] not in retry:
            return carry_capture(previous_summary(), old)
        state = {"archive_attempt": ladder["generated_at"]}
        try:
            profile = read(hero["build"])
            build = profile["build"]
        except (OSError, KeyError, TypeError, ValueError):
            if unchanged and old.get("profile_archive"):
                return carry_capture(previous_summary(), old) | state
            return dict(previous_summary(), **state, archive_state="unavailable")
        if (
            not isinstance(build, dict)
            or profile.get("hero") != hero["hero"]
            or profile.get("league") != league
            or not exact_profile_time(profile.get("updated_at"), hero.get("updated_at"))
        ):
            if unchanged and old.get("profile_archive"):
                return carry_capture(previous_summary(), old) | state
            return dict(previous_summary(), **state, archive_state="unverified")
        if remember_profile is not None:
            remember_profile(hero["build"], profile)
        try:
            summary = dict(hero, **ordinary_equipment(build, keystones))
            if keystones is None and unchanged and "keys" in old:
                summary["keys"] = old["keys"]
        except (ValueError, KeyError, TypeError):
            summary = previous_summary()

        # Full archives have stricter requirements than the ordinary Ladder index.
        # An absent passive map or malformed optional item detail never erases
        # exact, validated public item identities and linked skills.
        try:
            state["profile_archive"] = capture_profile(profile, hero)
            state["archive_state"] = "saved"
        except (ValueError, KeyError, TypeError, AttributeError):
            if unchanged and old.get("profile_archive"):
                return carry_capture(summary, old) | state
            state["archive_state"] = "unverified"
        return dict(summary, **state)

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        heroes = list(pool.map(equipment, ladder["heroes"]))
    covered = sum("worn" in h for h in heroes)
    if not covered and any(h.get("has_build") and h.get("build") for h in heroes):
        if any(isinstance(h.get("worn"), list) for h in cached.values()):
            raise ValueError(
                "No matching public equipment profiles; keeping the last usable index"
            )
        print("No matching public equipment profiles; initial ranking rows only")
    file.write_text(
        json.dumps(
            {
                "time": ladder["generated_at"],
                "league": league,
                "heroes": heroes,
                "covered": covered,
                "keystone_catalog_available": keystones is not None,
                "profile_archive_coverage": {
                    "saved": sum("profile_archive" in h for h in heroes),
                    "public": sum(
                        bool(h.get("has_build") and h.get("build")) for h in heroes
                    ),
                },
            },
            separators=(",", ":"),
        )
    )
    print(f"{covered}/{len(heroes)} profiles indexed")

    # The simulation can archive exact public payloads it already downloads,
    # but must not cause another tree read or replace a primary capture.
    return lambda profile, row: capture_profile(profile, row, cached_only=True)


if __name__ == "__main__":
    index(*sys.argv[1:])
