"""Plan or verify publication of a versioned, public Wiki archive comparison."""

import argparse
import json
from pathlib import Path

from game_data_monitor import BASELINE, GAME, fetch, utc

SCHEMA = "patch-data-v1"
BRANCH = "wiki-patch-data"
CAP = 192 * 1024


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


def publication(path):
    if path is None or not path.is_file():
        return None
    with path.open("rb") as stream:
        raw = stream.read(CAP + 1)
    if len(raw) > CAP:
        raise ValueError("Archive comparison exceeds the public size limit")
    data = json.loads(raw)
    if (
        data.get("schema") != SCHEMA
        or data.get("source") != "official-game-archive"
        or data.get("granularity") != "archive-endpoints"
        or not isinstance(data.get("changes"), list)
        or not len(data["changes"]) <= 64
    ):
        raise ValueError("Unsupported archive comparison")
    before = build(data["from"]["build"])
    after = build(data["to"]["build"])
    if before >= after:
        raise ValueError("Archive comparison did not advance")
    for endpoint, number in (("from", before), ("to", after)):
        if data[endpoint].get("url") not in (
            f"{GAME}static/b{number}",
            f"{GAME}static/b{number}/",
            f"{GAME}static/b{number}/game_data/",
        ):
            raise ValueError("Unexpected archive URL")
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
