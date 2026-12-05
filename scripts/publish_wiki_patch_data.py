"""Plan or verify publication of a versioned, public Wiki archive comparison."""

import argparse
import json
import math
from pathlib import Path

from game_data_monitor import BASELINE, GAME, fetch, utc

SCHEMA = "patch-data-v1"
CAP = 256 * 1024
MAX_ROWS = 200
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


def target(version, index):
    current = build(index["game_build"])
    hotfix = index["hotfix"]
    if (
        version.get("schema") != 1
        or index.get("schema") != 2
        or type(hotfix) is not int
        or not 0 <= hotfix <= 9999
        or index.get("archive") != f"v1/static/b{current}"
        or version["game_data"].get("game_build") != current
        or version["game_data"].get("patch") != index["patch"]
    ):
        raise ValueError("Official archive metadata has not converged")
    utc(index["game_data_updated_at"])
    return current


def text(value, limit):
    return (
        isinstance(value, str)
        and 0 < len(value) <= limit
        and not any(ord(char) < 32 or ord(char) == 127 for char in value)
    )


def scalar(value):
    return (
        type(value) is bool
        or (type(value) in (float, int) and math.isfinite(value))
        or value == ""
        or text(value, 1200)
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
            or row["before"] == row["after"]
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
    for endpoint, number in (("from", before), ("to", after)):
        item = data[endpoint]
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
    if after < before:
        raise ValueError("Official game build would regress the public feed")
    return (before, after) if after > before else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--verify", type=Path)
    parser.add_argument("--from-build", type=int)
    parser.add_argument("--to-build", type=int)
    args = parser.parse_args()
    prior = publication(args.previous)
    baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
    if args.verify:
        expected = build(args.from_build), build(args.to_build)
        if publication(args.verify) != expected:
            raise ValueError("Wrong official build pair in staged comparison")
        if expected[0] != (prior[1] if prior else build(baseline["game_build"])):
            raise ValueError("Published archive comparison advanced during staging")
        return
    version = fetch(GAME + "version.json")
    index = fetch(GAME + "game-data/index.json")
    pair = plan(version, index, prior, baseline)
    if pair:
        print(*pair)


if __name__ == "__main__":
    main()
