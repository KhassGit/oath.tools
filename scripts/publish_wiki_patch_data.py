"""Plan or verify publication of a versioned, public Wiki archive comparison."""

import argparse
import json
import math
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from functools import cache
from pathlib import Path

from build_wiki_patch_data import (
    comparison,
    endpoint,
    json_bytes,
    read_archive,
    read_document,
)
from game_data_monitor import (
    GAME,
    legacy_rules,
    matching_version,
    supported_metadata,
    utc,
)

# Bootstrap once from the reviewed build bundled with the compatible app.
# Do not follow the separately updated alert monitor baseline.
SEED = {"game_build": 102, "game_data_updated_at": "2026-12-04T16:17:59Z"}
SCHEMA = "patch-data-v1"
CAP = 256 * 1024
MAX_ROWS = 200
MAX_ADJACENT_GAP = 3
TABLES = {
    "skills": {"skills.json", "late2.json"},
    "supports": {"supports.json"},
    "passives": {"passive_tree.json"},
    "oath_masteries": {"oath_masteries.json"},
}


def build(value):
    if type(value) is not int or not 1 <= value <= 999999:
        raise ValueError("Invalid official build")
    return value


class IncompatibleArchiveRules(ValueError):
    """The official rules discontinuity is known, but has no trusted comparator."""


def target(version, index):
    current = build(index["game_build"])
    hotfix = index["hotfix"]
    files = index.get("files")
    required_files = set().union(*TABLES.values())
    # The old late2 table is explicitly retired in official rules v2.
    retired = index.get("retired_files")
    incompatible = (
        type(index.get("rules_version")) is int
        and index["rules_version"] == 2
        and isinstance(retired, list)
        and all(isinstance(name, str) for name in retired)
        and "late2" in retired
    )
    if incompatible:
        required_files.remove("late2.json")
    if (
        not supported_metadata(version, index)
        or (not legacy_rules(index) and not incompatible)
        or type(hotfix) is not int
        or not 0 <= hotfix <= 9999
        or index.get("build_pending") is not False
        or not isinstance(files, list)
        or not all(isinstance(name, str) for name in files)
        or not required_files.issubset(files)
        or not isinstance(index.get("data_hash"), str)
        or not re.fullmatch(r"[a-f0-9]{16,64}", index["data_hash"])
        or index.get("archive") != f"v1/static/b{current}"
        or not isinstance(index.get("patch"), str)
        or not re.fullmatch(r"[0-9]{1,6}(?:\.[0-9]{1,6}){0,3}", index["patch"])
        or not matching_version(version, index)
    ):
        raise ValueError("Official archive metadata has not converged")
    utc(index["game_data_updated_at"])
    return current


def text(value, limit, *, blank=False):
    return (
        isinstance(value, str)
        and (blank or bool(value.strip()))
        and not any(unicodedata.category(char) in {"Cc", "Cf", "Cs"} for char in value)
        and len(value.encode("utf-16-le")) // 2 <= limit
    )


def scalar(value):
    return (
        type(value) is bool
        or (type(value) in (float, int) and math.isfinite(value))
        or text(value, 600, blank=True)
    )


def check_rows(data):
    rows = data.get("changes")
    total = data.get("totalChanges")
    if (
        not isinstance(rows, list)
        or len(rows) > MAX_ROWS
        or type(total) is not int
        or total < len(rows)
        or data.get("truncated") is not (total > len(rows))
    ):
        raise ValueError("Malformed archive comparison totals")
    seen = set()
    for row in rows:
        if (
            not isinstance(row, dict)
            or not set(row).issubset(
                {"table", "file", "id", "name", "field", "before", "after"}
            )
            or row.get("table") not in TABLES
            or row.get("file") not in TABLES[row["table"]]
            or not text(row.get("id"), 160)
            or not text(row.get("field"), 200)
            or ("name" in row and not text(row["name"], 240))
            or not scalar(row.get("before"))
            or not scalar(row.get("after"))
            or (
                (type(row["before"]) is bool) == (type(row["after"]) is bool)
                and row["before"] == row["after"]
            )
        ):
            raise ValueError("Malformed archive comparison row")
        key = row["table"], row["file"], row["id"], row["field"]
        if key in seen:
            raise ValueError("Duplicate archive comparison row")
        seen.add(key)


def publication(path):
    if path is None or not path.is_file():
        return None
    with path.open("rb") as stream:
        raw = stream.read(CAP + 1)
    if len(raw) > CAP:
        raise ValueError("Archive comparison exceeds the public size limit")
    data = json.loads(raw)
    if (
        not isinstance(data, dict)
        or set(data)
        != {
            "schema",
            "source",
            "granularity",
            "from",
            "to",
            "changes",
            "totalChanges",
            "truncated",
        }
        or data.get("schema") != SCHEMA
        or data.get("source") != "official-game-archive"
        or data.get("granularity") != "archive-endpoints"
    ):
        raise ValueError("Unsupported archive comparison")
    check_rows(data)
    before = build(data["from"]["build"])
    after = build(data["to"]["build"])
    if before >= after:
        raise ValueError("Archive comparison did not advance")
    for side, number in (("from", before), ("to", after)):
        item = data[side]
        if (
            set(item) != {"build", "url", "hotfix"}
            or item["hotfix"] is not None
            or item["url"] != f"{GAME}static/b{number}/game_data/"
        ):
            raise ValueError("Unexpected archive URL or hotfix")
    return before, after


def plan(version, index, current, baseline):
    before = current[1] if current else build(baseline["game_build"])
    after = target(version, index)
    if "game_data_updated_at" in baseline and utc(index["game_data_updated_at"]) < utc(
        baseline["game_data_updated_at"]
    ):
        raise ValueError("Official data revision would regress the reviewed baseline")
    if after < before:
        raise ValueError("Official game build would regress the public feed")
    if not legacy_rules(index):
        raise IncompatibleArchiveRules(
            f"Official build {after} uses rules v2; late2 is retired and legacy values "
            "are not comparable. Retaining the last verified archive until a v2 comparator is available."
        )
    return (before, after) if after > before else None


def history_pairs(pair):
    before, after = pair
    delta = after - before
    if 1 < delta <= MAX_ADJACENT_GAP:
        return (pair, *((number, number + 1) for number in range(before, after)))
    return (pair,)


def history_name(pair):
    return f"{pair[0]}-{pair[1]}.json"


def stage_history(directory, pair, *, fetch=read_archive):
    pairs = history_pairs(pair)
    if len(pairs) > 1:
        fetch = cache(fetch)
        with ThreadPoolExecutor(max_workers=2) as pool:
            # Fetch each build exactly once, keeping the usual two streams.
            builds = range(pair[0], pair[1] + 1)
            list(pool.map(lambda number: endpoint(number, fetch), builds))

    # Resolve all official comparisons before writing any file. An unavailable
    # intermediate archive must not silently advance a bounded batch.
    payloads = {
        endpoints: json_bytes(comparison(*endpoints, fetch=fetch))
        for endpoints in pairs
    }
    directory.mkdir()
    for endpoints, payload in payloads.items():
        (directory / history_name(endpoints)).write_bytes(payload)


def verify_history(directory, pair):
    expected = {history_name(endpoints): endpoints for endpoints in history_pairs(pair)}
    if {entry.name for entry in directory.iterdir()} != set(expected):
        raise ValueError("Wrong set of staged archive comparisons")
    for filename, endpoints in expected.items():
        if publication(directory / filename) != endpoints:
            raise ValueError(f"Wrong official build pair in {filename}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify", type=Path)
    mode.add_argument("--stage-history", type=Path)
    mode.add_argument("--verify-history", type=Path)
    parser.add_argument("--from-build", type=int)
    parser.add_argument("--to-build", type=int)
    args = parser.parse_args()
    try:
        prior = publication(args.previous)
        version = read_document(GAME + "version.json", CAP)
        index = read_document(GAME + "game-data/index.json", CAP)
        try:
            pair = plan(version, index, prior, SEED)
        except IncompatibleArchiveRules as error:
            if args.stage_history:
                # No directories or outputs: the publisher will not run.
                print(f"::warning::{error}", file=sys.stderr)
                return
            raise
        if args.stage_history:
            if pair is None:
                return
            if pair[1] - pair[0] > MAX_ADJACENT_GAP:
                print(
                    "Archive gap exceeds the bound for adjacent comparisons; staging aggregate only.",
                    file=sys.stderr,
                )
            stage_history(args.stage_history, pair)
            verify_history(args.stage_history, pair)
            print(*pair)
        elif args.verify_history:
            expected = build(args.from_build), build(args.to_build)
            if expected != pair:
                raise ValueError(
                    "Official or published archive advanced during staging"
                )
            verify_history(args.verify_history, pair)
        elif args.verify:
            expected = build(args.from_build), build(args.to_build)
            if publication(args.verify) != expected:
                raise ValueError("Wrong official build pair in staged comparison")
            if expected != pair:
                raise ValueError(
                    "Official or published archive advanced during staging"
                )
        elif pair:
            print(*pair)
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.exit(1, f"Could not plan or verify archive publication: {error}\n")


if __name__ == "__main__":
    main()
