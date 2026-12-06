"""Public trade league aggregates. Archive UTC hourly observations and maintain compact feeds for the overlay."""

import collections
import concurrent.futures
import datetime as dt
import gzip
import http.client
import json
import pathlib
import re
import statistics
import sys
import time
import zlib
from io import BytesIO
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import brotli
from market_wayback import record_wayback

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scanner"))
from currency_quotes import exchange_rates, silver_price

API = "https://api.playbrokenoath.com/v1/"
MAX_WIRE_BYTES = 16 * 1024 * 1024
MAX_JSON_BYTES = 32 * 1024 * 1024
# Public market files can be cached for up to two minutes.
ROLLOVER_WAIT_SECONDS = 125


class SnapshotChanged(ValueError):
    """Snapshot metadata or pages are incomplete or inconsistent."""


class SnapshotRollover(SnapshotChanged):
    """The index and its valid pages disagree on the published generation."""


def fetch(path):
    request = Request(API + path, headers={"Accept-Encoding": "gzip, br"})
    with urlopen(request, timeout=45) as response:
        payload = response.read(MAX_WIRE_BYTES + 1)
        if len(payload) > MAX_WIRE_BYTES:
            raise SnapshotChanged("Market response too large")
        encoding = response.headers.get("Content-Encoding", "").strip().lower()
        if encoding == "br":
            decoder = brotli.Decompressor()
            output = bytearray()
            for start in range(0, len(payload), 4096):
                output.extend(decoder.process(payload[start : start + 4096]))
                if len(output) > MAX_JSON_BYTES:
                    raise SnapshotChanged("Market JSON too large")
            if not decoder.is_finished():
                raise EOFError("Incomplete Brotli market response")
            payload = output
        elif encoding == "gzip":
            with gzip.GzipFile(fileobj=BytesIO(payload)) as source:
                payload = source.read(MAX_JSON_BYTES + 1)
        elif encoding not in ("", "identity"):
            raise SnapshotChanged("Unsupported market content encoding")
        if len(payload) > MAX_JSON_BYTES:
            raise SnapshotChanged("Market JSON too large")
        return json.loads(payload)


def snapshot_time(value):
    try:
        stamp = dt.datetime.fromisoformat(value)
        if stamp.tzinfo is not None:
            return stamp.astimezone(dt.UTC)
    except (TypeError, ValueError):
        pass
    raise SnapshotChanged("Invalid market snapshot timestamp")


def load_snapshot(league):
    def market(path):
        return fetch(f"market/{league}/{path}")

    index = market("index.json")
    stamp = snapshot_time(index.get("generated_at"))
    files, total = index.get("files"), index.get("total")
    if (
        index.get("league") != league
        or type(total) is not int
        or total < 0
        or not isinstance(files, list)
        or not all(
            isinstance(f, str) and re.fullmatch(r"page-[1-9]\d*\.json", f)
            for f in files
        )
        or len(set(files)) != len(files)
    ):
        raise SnapshotChanged("Invalid market snapshot index")

    def read_page(file):
        page = market(file)
        rows = page.get("listings")
        if (
            page.get("league") != league
            or page.get("page") != int(file[5:-5])
            or not isinstance(rows, list)
            or page.get("count") != len(rows)
        ):
            raise SnapshotChanged("Market page did not match its index")
        if snapshot_time(page.get("generated_at")) != stamp:
            raise SnapshotRollover("Market page belongs to a different generation")
        return rows

    listings = {}
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for page in pool.map(read_page, files):
            for row in page:
                key = row["id"]
                if key in listings:
                    raise SnapshotChanged("Duplicate listing in market snapshot")
                listings[key] = row
    if len(listings) != total:
        raise SnapshotChanged("Market listing total did not match its index")
    if market("index.json") != index:
        raise SnapshotRollover("Market index changed before completion")
    return index, stamp, listings


def read_snapshot(league):
    for delay in (2, 5, ROLLOVER_WAIT_SECONDS, None):
        try:
            return load_snapshot(league)
        except HTTPError as exc:
            if delay not in (2, 5) or exc.code not in {404, 500, 502, 503, 504}:
                raise
            reason = f"HTTP {exc.code}"
        except (
            SnapshotChanged,
            UnicodeDecodeError,
            json.JSONDecodeError,
            URLError,
            TimeoutError,
            http.client.IncompleteRead,
            gzip.BadGzipFile,
            brotli.error,
            zlib.error,
            EOFError,
        ) as exc:
            if delay is None or (
                delay == ROLLOVER_WAIT_SECONDS and not isinstance(exc, SnapshotRollover)
            ):
                raise
            reason = type(exc).__name__
        print(
            f"Retrying {league} market snapshot in {delay}s ({reason})", file=sys.stderr
        )
        time.sleep(delay)


def record(folder, league):
    index, observed_at, listings = read_snapshot(league)
    stamp = observed_at.isoformat()
    day = observed_at.date()
    groups = collections.defaultdict(list)

    def order(row):
        costs = {k: v for k, v in (row.get("price_resources") or {}).items() if v > 0}
        if row["price_gold"] > 0:
            costs["gold"] = row["price_gold"]
        return (
            row["base"].lower(),
            costs,
            row["seller"],
            max(1, row["item"].get("count", 1)),
        )

    book = exchange_rates(map(order, listings.values()))
    for row in listings.values():
        _, costs, _, count = order(row)
        if not costs:
            continue
        converted = silver_price(costs, count, book)
        if converted is not None and set(costs) <= {"gloomsilver", "rivenstone"}:
            currency, amount = "gloomsilver", converted * count
        elif len(costs) == 1:
            currency, amount = next(iter(costs.items()))
        else:
            continue
        key = (
            row["base"].lower(),
            (row.get("unique") or "").lower(),
            row["rarity"],
            row.get("slot", ""),
            currency,
        )
        groups[key].append(amount / max(1, row["item"].get("count", 1)))

    def summarize(key, values):
        floor = min(values)
        near = sum(price <= floor * 1.1 + 1e-10 for price in values)
        return [
            *key,
            round(statistics.median(values), 4),
            round(floor, 4),
            len(values),
            near,
        ]

    pathlib.Path(folder).mkdir(parents=True, exist_ok=True)
    file = pathlib.Path(folder) / "history.json"
    days = json.loads(file.read_text()) if file.exists() else {}
    if any(snapshot_time(entry["time"]) > observed_at for entry in days.values()):
        print(f"{league}: retaining newer market history")
        return
    days = {
        k: v
        for k, v in days.items()
        if day - dt.timedelta(days=29) <= dt.date.fromisoformat(k) <= day
    }
    snapshot = {
        "time": stamp,
        "directQuotes": True,
        "exchange": {
            coin: quote["rate"] for coin, quote in book.items() if quote.get("rate")
        },
        "capped": index["capped"],
        "rows": [summarize(key, values) for key, values in sorted(groups.items())],
    }
    archive_hour(folder, snapshot, days.values())
    if not record_wayback(pathlib.Path(folder), league, observed_at, index, listings):
        print(f"{league}: retaining last valid lot observations", file=sys.stderr)
    days[str(day)] = snapshot
    file.write_text(json.dumps(days, separators=(",", ":")), encoding="utf8")
    print(stamp, len(groups), "series", len(days), "days")


def archive_hour(folder, snapshot, daily_history):
    root = pathlib.Path(folder)
    recent_file = root / "recent-hours.json"
    recent = json.loads(recent_file.read_bytes()) if recent_file.exists() else {}
    for entry in [*daily_history, snapshot]:
        if not entry.get("directQuotes"):
            continue
        time = dt.datetime.fromisoformat(entry["time"]).astimezone(dt.UTC)
        hour = time.replace(minute=0, second=0, microsecond=0)
        key = hour.isoformat(timespec="seconds")
        if key in recent and recent[key]["time"] >= entry["time"]:
            continue
        archive = root / "hours" / str(hour.date()) / f"{hour:%H}.json"
        archive.parent.mkdir(parents=True, exist_ok=True)
        if (
            not archive.exists()
            or json.loads(archive.read_bytes())["time"] < entry["time"]
        ):
            archive.write_text(
                json.dumps(entry, separators=(",", ":")), encoding="utf8"
            )
        recent[key] = entry
    cutoff = dt.datetime.fromisoformat(snapshot["time"]) - dt.timedelta(hours=48)
    recent = {
        k: v
        for k, v in recent.items()
        if dt.datetime.fromisoformat(v["time"]) >= cutoff
    }
    recent_file.write_text(json.dumps(recent, separators=(",", ":")), encoding="utf8")


def active_leagues():
    now = dt.datetime.now(dt.UTC)
    return [
        row["id"]
        for row in fetch("leagues.json")["leagues"]
        if row.get("trade")
        and re.fullmatch(r"[a-z0-9]+-(sc|hc)-trade", row["id"])
        and dt.datetime.fromisoformat(row["starts_at"])
        <= now
        < dt.datetime.fromisoformat(row["ends_at"])
    ]


if __name__ == "__main__":
    if sys.argv[1:] == ["--list"]:
        print(json.dumps(active_leagues()))
    else:
        root = pathlib.Path(sys.argv[1])
        leagues = sys.argv[2:] or active_leagues()
        for league in leagues:
            if not re.fullmatch(r"[a-z0-9]+-(sc|hc)-trade", league):
                raise ValueError("Invalid public trade league")
            record(
                root if league == "bt1-sc-trade" else root / "leagues" / league, league
            )
