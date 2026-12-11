"""Catalog recent UTC dates with actual published Ladder snapshots."""

import datetime as dt
import json
import pathlib
import re
import subprocess
import sys

LIMIT = 45
REVISION = re.compile(r"[a-f0-9]{40}\Z")
LEAGUE = re.compile(r"[a-z0-9-]{1,48}\Z")


def utc_time(value):
    if not isinstance(value, str) or not value.startswith(value[:10] + "T"):
        raise ValueError("Invalid snapshot time")
    time = dt.datetime.fromisoformat(value)
    if time.utcoffset() != dt.timedelta(0):
        raise ValueError("Expected UTC snapshot time")
    return time


def history(league, previous, revisions):
    if previous.get("schema") != 1 or previous.get("league") != league:
        raise ValueError("Invalid previous history")
    entries = {}
    for entry in previous["snapshots"]:
        time = utc_time(entry["time"])
        if entry["day"] != time.date().isoformat() or not REVISION.fullmatch(
            entry["revision"]
        ):
            raise ValueError("Invalid previous entry")
        entries[entry["day"]] = entry
    for revision, snapshot in revisions:
        if not REVISION.fullmatch(revision):
            raise ValueError("Invalid Git revision")
        if not snapshot.get("heroes"):
            continue
        time = utc_time(snapshot["time"])
        day = time.date().isoformat()
        old = entries.get(day)
        if old is None or time > utc_time(old["time"]):
            entries[day] = {"day": day, "time": snapshot["time"], "revision": revision}
    return {
        "schema": 1,
        "league": league,
        "snapshots": [entries[day] for day in sorted(entries, reverse=True)[:LIMIT]],
    }


def publish(folder, league):
    if not LEAGUE.fullmatch(league):
        raise ValueError("Invalid league")
    root = pathlib.Path(folder)
    path = (
        pathlib.Path() if league == "bt1-sc-trade" else pathlib.Path("ladders", league)
    )
    target = root / path / "ladder-history-v1.json"
    ladder = path / "ladder.json"

    def git(*args):
        return subprocess.check_output(["git", "-C", str(root), *args], text=True)

    def revisions():
        for revision in git(
            "log", "-n", "64", "--format=%H", "HEAD", "--", str(ladder)
        ).splitlines():
            # A shallow boundary or a removal commit need not contain the file.
            object_id = f"{revision}:{ladder.as_posix()}"
            check = subprocess.run(
                ["git", "-C", str(root), "cat-file", "-e", object_id],
                capture_output=True,
                check=False,
            )
            if check.returncode == 0:
                yield revision, json.loads(git("show", object_id))

    previous = (
        json.loads(target.read_text())
        if target.exists()
        else {"schema": 1, "league": league, "snapshots": []}
    )
    document = history(league, previous, revisions())
    if document["snapshots"]:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(
            json.dumps(document, separators=(",", ":"), sort_keys=True) + "\n"
        )


def commit_captures_and_history(folder):
    root = pathlib.Path(folder)

    def commit_index(message):
        cmd = ["git", "-C", str(root)]
        changed = subprocess.run([*cmd, "diff", "--cached", "--quiet"], check=False)
        if changed.returncode == 1:
            subprocess.run([*cmd, "commit", "-m", message], check=True)
        else:
            changed.check_returncode()

    # Build immutable snapshot objects first. The caller pushes both commits
    # together, so no remote head can contain a capture without its catalog.
    commit_index("Refresh public ladder equipment index")
    folders = root / "ladders"
    leagues = {"bt1-sc-trade"}
    if folders.is_dir():
        leagues.update(
            entry.name
            for entry in folders.iterdir()
            if entry.is_dir() and not entry.is_symlink()
        )
    for league in sorted(leagues):
        publish(root, league)
        path = (
            pathlib.Path()
            if league == "bt1-sc-trade"
            else pathlib.Path("ladders", league)
        ) / "ladder-history-v1.json"
        if (root / path).is_file():
            subprocess.run(["git", "-C", str(root), "add", "--", str(path)], check=True)
    commit_index("Index public Ladder captures by UTC date")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--publish-staged":
        commit_captures_and_history(sys.argv[2])
    else:
        publish(*sys.argv[1:])
