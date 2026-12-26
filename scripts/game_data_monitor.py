"""Check official game-data revisions and announcements without a game install."""

import argparse
import json
import re
import subprocess
from datetime import UTC, datetime
from pathlib import Path

GAME = "https://api.playbrokenoath.com/v1/"
NEWS = (
    "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/"
    "?appid=5452900&count=12&maxlength=1&feeds=steam_community_announcements"
)
BASELINE = Path(__file__).with_name("game-data-monitor-baseline.json")


def fetch(url):
    # The public CDN can serve cached Brotli regardless of the identity header.
    command = [
        "curl",
        "--fail",
        "--silent",
        "--show-error",
        "--compressed",
        "--proto",
        "=https",
        "--max-time",
        "15",
        "--max-filesize",
        "262144",
        "--user-agent",
        "oath.tools public game data monitor",
        url,
    ]
    with subprocess.Popen(command, stdout=subprocess.PIPE) as process:
        data = process.stdout.read(256 * 1024 + 1)
        if len(data) > 256 * 1024:
            process.kill()
            raise ValueError("Unexpectedly large public metadata response")
        if process.wait():
            raise ValueError("Could not fetch official source")
    return json.loads(data)


def integer(value, name):
    if type(value) is not int or value < 1:
        raise ValueError(f"Invalid {name}")
    return value


def utc(value):
    dt = datetime.fromisoformat(value)
    if dt.utcoffset() is None:
        raise ValueError("Missing timezone on revision time")
    return dt.astimezone(UTC)


def supported_metadata(version, index):
    # The version envelope changed in Patch 125; the game-data index stays v2.
    return (
        isinstance(version, dict)
        and isinstance(index, dict)
        and type(version.get("schema")) is int
        and version["schema"] in (1, 2)
        and type(index.get("schema")) is int
        and index["schema"] == 2
    )


def matching_version(version, index):
    build, patch = index["game_build"], index["patch"]
    meta = version.get("game_data")
    return (
        isinstance(meta, dict)
        and type(meta.get("game_build")) is int
        and meta["game_build"] == build
        and meta.get("patch") == patch
        and (
            version["schema"] == 1
            or (
                type(version.get("game_build")) is int
                and version["game_build"] == build
                and version.get("patch") == patch
            )
        )
    )


def legacy_rules(index):
    rules = index.get("rules_version", 1)
    return type(rules) is int and rules == 1


def game_signal(version, index, baseline):
    if not supported_metadata(version, index):
        raise ValueError("Unsupported public metadata schema")
    build = integer(index["game_build"], "game-data build")
    patch = index["patch"]
    if not isinstance(patch, str) or not re.fullmatch(
        r"[0-9]{1,6}(?:\.[0-9]{1,6}){0,3}", patch
    ):
        raise ValueError("Unrecognized patch label")
    if not matching_version(version, index) or (
        version["schema"] == 2 and index.get("build_pending") is not False
    ):
        raise ValueError(
            "The version and game-data feeds are not on the same patch yet"
        )
    files = index["files"]
    if not isinstance(files, list) or "passive_tree.json" not in files:
        raise ValueError("Missing public game data file list")
    updated = utc(index["game_data_updated_at"])
    last = utc(baseline["game_data_updated_at"])
    print(
        f"Official game data: Patch {patch}, build {build}, revision {updated.isoformat()}"
    )
    if build < baseline["game_build"] or updated < last:
        raise ValueError("Public game-data revision regressed")
    if build == baseline["game_build"] and updated == last:
        return None
    stamp = updated.strftime("%Y%m%dT%H%M%SZ")
    legacy = legacy_rules(index)
    return {
        "price_check_builds": [baseline["game_build"], build]
        if legacy and build > baseline["game_build"]
        else [],
        "title": f"Broken Oath data revision: build {build}, {stamp}",
        "body": (
            f"Public game-data index now reports Patch {patch}, build {build}, "
            f"updated {updated.isoformat()}.\n\n"
            f"[Official game-data index]({GAME}game-data/index.json) · "
            "[API documentation](https://playbrokenoath.com/api)\n\n"
            "Review changed public records before advancing the Wiki snapshot. "
            "For Price Check, replay real clipboard exports and confirm exact-variant market matches. "
            "A same-build hotfix requires the previously recorded table hashes; do not use an older build as a substitute. "
            "This is not an official patch note or formula verification."
            + (
                "\n\nThe official rules format is not supported by the legacy projection. "
                "No legacy Price Check archive audit is requested; verify the new format first."
                if not legacy
                else ""
            )
        ),
    }


def news_signal(data, baseline):
    feed = data["appnews"]
    if feed["appid"] != 5452900 or not isinstance(feed["newsitems"], list):
        raise ValueError("Unexpected Steam news feed")
    official = []
    for item in feed["newsitems"]:
        if item.get("feedname") != "steam_community_announcements":
            continue
        gid = item["gid"]
        if not isinstance(gid, str) or not re.fullmatch(r"[0-9]{7,24}", gid):
            raise ValueError("Unexpected Steam announcement id")
        official.append((integer(item["date"], "announcement date"), int(gid)))
    if not official:
        raise ValueError("No official Steam announcements in response")
    date, gid = max(official)
    print(f"Latest official Steam announcement: {gid} ({date})")
    if (date, gid) <= (baseline["steam_date"], int(baseline["steam_gid"])):
        return None
    return {
        "title": f"Broken Oath developer announcement: {gid}",
        "body": (
            f"[Official Steam announcement](https://store.steampowered.com/news/app/5452900/view/{gid})\n\n"
            "Check whether this announces a patch or playtest; it does not prove that game tables changed."
        ),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
    results = []
    failures = []
    sources = {
        "game-data": lambda: game_signal(
            fetch(GAME + "version.json"), fetch(GAME + "game-data/index.json"), baseline
        ),
        "Steam": lambda: news_signal(fetch(NEWS), baseline),
    }
    for source, read in sources.items():
        try:
            if result := read():
                results.append(result)
        except (OSError, KeyError, TypeError, ValueError) as error:
            failures.append(source)
            print(f"{source} check failed: {error}")
    args.out.write_text(json.dumps(results), encoding="utf-8")
    print(f"{len(results)} new candidate signals (before GitHub deduplication).")
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(main())
