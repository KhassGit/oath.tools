"""Pick active public trade leagues at one timezone-aware instant."""

import datetime as dt
import json
import re
import sys
from pathlib import Path

LEAGUE_ID = re.compile(r"[a-z0-9-]+\Z")


def instant(value):
    parsed = dt.datetime.fromisoformat(value)
    if parsed.utcoffset() is None:
        raise ValueError("League timestamp must include a UTC offset")
    return parsed


def active_trade_ids(directory, now):
    if now.utcoffset() is None:
        raise ValueError("Comparison time must include a UTC offset")
    selected = []
    for league in directory["leagues"]:
        if league.get("trade") is not True:
            continue
        starts_at, ends_at = league.get("starts_at"), league.get("ends_at")
        if starts_at is None or ends_at is None:
            continue
        if instant(starts_at) <= now < instant(ends_at):
            league_id = league["id"]
            if not isinstance(league_id, str) or not LEAGUE_ID.fullmatch(league_id):
                raise ValueError("Invalid active trade league ID")
            selected.append(league_id)
    return selected


if __name__ == "__main__":
    document = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    for entry in active_trade_ids(document, dt.datetime.now(dt.UTC)):
        print(entry)
