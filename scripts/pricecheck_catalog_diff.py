"""Compare the exact public build archives used by Price Check; no install or writes."""

import argparse
import json
import subprocess

from game_data_monitor import GAME

TABLES = {
    "item_bases": ("bases", "Id"),
    "uniques": ("uniques", "Id"),
    "affixes": ("affixes", "Id"),
    "stat_text": ("texts", "Key"),
}
LIMIT = 8 * 1024 * 1024


def read_archive(build, table):
    command = [
        "curl",
        "--fail",
        "--silent",
        "--show-error",
        "--compressed",
        "--proto",
        "=https",
        "--max-time",
        "25",
        "--max-filesize",
        str(LIMIT),
        f"{GAME}static/b{build}/{table}.json",
    ]
    with subprocess.Popen(command, stdout=subprocess.PIPE) as process:
        raw = process.stdout.read(LIMIT + 1)
        if len(raw) > LIMIT:
            process.kill()
            raise ValueError(f"{table} exceeded the public table limit")
        if process.wait():
            raise ValueError(f"Official archive b{build}/{table} is unavailable")
    return json.loads(raw)


def rows_by_id(data, table):
    group, key = TABLES[table]
    rows = data[group]
    result = {row[key]: row for row in rows}
    if not result or len(result) != len(rows):
        raise ValueError(f"Missing or duplicate identifiers in {table}")
    return result


def compare(before, after):
    common = before.keys() & after.keys()
    changed = [key for key in common if before[key] != after[key]]
    identity = [
        key
        for key in changed
        if any(
            before[key].get(field) != after[key].get(field)
            for field in ("Name", "BaseId", "Slot", "Class", "TypeName", "Primal")
        )
    ]
    variant = [
        key
        for key in changed
        if any(
            before[key].get(field) != after[key].get(field)
            for field in ("Forged", "Implicits", "Tags")
        )
    ]
    return (
        len(after.keys() - before.keys()),
        len(before.keys() - after.keys()),
        len(changed),
        len(identity),
        len(variant),
    )


def summary(before, after):
    lines = [
        f"### Price Check catalog audit: archived build {before} to {after}",
        "",
        "| Table | Added | Removed | Changed | Identity | Variant inputs |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for table in TABLES:
        left = rows_by_id(read_archive(before, table), table)
        right = rows_by_id(read_archive(after, table), table)
        counts = " | ".join(map(str, compare(left, right)))
        lines.append(f"| {table} | {counts} |")
    lines += [
        "",
        "Only the four named tables were compared. Separate Riven, Pen and Vow affixes, mythic lines, and runes were not checked.",
        "An unchanged table does not verify the clipboard format or the market schema.",
        "Check real exports for base/variant and rolled modifiers, then replay matching offers for the correct league.",
        "These are official build archives, not installed Steam build IDs or an exact comparison of live hotfix revisions.",
    ]
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=int)
    parser.add_argument("after", type=int)
    args = parser.parse_args()
    if not 0 < args.before < args.after < 1_000_000:
        parser.error("Supply two different positive game build numbers, oldest first")
    print(summary(args.before, args.after))


if __name__ == "__main__":
    main()
