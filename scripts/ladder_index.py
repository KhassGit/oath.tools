"""Build one shared SC Trade equipment index from the public ladder."""

import concurrent.futures
import json
import pathlib
import sys
import threading
import time
from urllib.request import urlopen

from ladder_profile_archive import (
    carry_capture,
    equal_time,
    matching_tree,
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


def index(folder, league="bt1-sc-trade"):
    file = pathlib.Path(folder) / "ladder.json"
    ladder = read(f"ladder/{league}.json")
    previous = json.loads(file.read_text()) if file.exists() else {}
    cached = {h["hero"]: h for h in previous.get("heroes", [])}

    retry = retry_set(ladder["heroes"], cached)

    keystones = {k["id"] for k in read(f"meta/{league}.json")["keystones"]}

    tree_cache = {}
    tree_lock = threading.Lock()

    def save_tree(snapshot):
        version = snapshot.get("saved_on_build")
        if type(version) is not int or not 1 <= version <= 1000000:
            return None
        with tree_lock:
            if version not in tree_cache:
                if len(tree_cache) >= 8:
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

    def equipment(hero):
        if not hero.get("has_build") or not hero.get("build"):
            return hero
        old = cached.get(hero["hero"], {})
        unchanged = (
            old.get("updated_at") == hero.get("updated_at") and "skill_links" in old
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
            return dict(previous_summary(), **state, archive_state="unavailable")
        if (
            not isinstance(build, dict)
            or profile.get("hero") != hero["hero"]
            or profile.get("league") != league
            or not equal_time(profile.get("updated_at"), hero.get("updated_at"))
        ):
            return dict(previous_summary(), **state, archive_state="unverified")
        try:
            snapshot = project(profile, hero, league)
        except (ValueError, KeyError, TypeError, AttributeError):
            return dict(previous_summary(), **state, archive_state="unverified")
        try:
            snapshot["tree_archive"] = save_tree(snapshot)
            state["profile_archive"] = write_object(folder, snapshot)
            state["archive_state"] = "saved"
        except ValueError:
            state["archive_state"] = "unverified"
        build = snapshot["build"]
        used = set(build.get("hotbar", [])) | {
            k for k, v in build.get("skill_damage", {}).items() if v > 0
        }
        gems = {
            gem
            for skill in build["skills"]
            if not used or skill["skill"] in used
            for gem in [skill["skill"], *skill.get("supports", [])]
            if gem and gem.lower() not in ("hidden", "none")
        }
        return dict(
            hero,
            **state,
            skill_links={
                skill: sorted(
                    {
                        support
                        for row in build["skills"]
                        if row["skill"] == skill
                        for support in row.get("supports", [])
                        if support and support.lower() not in ("hidden", "none")
                    }
                )
                for skill in {
                    row["skill"]
                    for row in build["skills"]
                    if row.get("skill")
                    and row["skill"].lower() not in ("hidden", "none")
                    and (not used or row["skill"] in used)
                }
            },
            gear_keys=[
                [i["base"].lower(), (i.get("unique") or "").lower(), i["rarity"]]
                for i in build["items"]
            ],
            gems=sorted(gems),
            bases=sorted({i["base"] for i in build["items"]}),
            keys=sorted(set(build.get("passive_nodes", [])) & keystones),
            worn=sorted(
                {
                    item["unique"].lower()
                    for item in build["items"]
                    if item.get("unique")
                }
            ),
        )

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        heroes = list(pool.map(equipment, ladder["heroes"]))
    covered = sum("worn" in h for h in heroes)
    if not covered and any(h.get("build") for h in heroes):
        print("No matching public equipment profiles; preserving ranking rows")
    file.write_text(
        json.dumps(
            {
                "time": ladder["generated_at"],
                "heroes": heroes,
                "covered": covered,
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


if __name__ == "__main__":
    index(*sys.argv[1:])
