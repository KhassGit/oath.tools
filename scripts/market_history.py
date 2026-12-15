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
from email.utils import parsedate_to_datetime
from io import BytesIO
from threading import Lock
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
POLL_INTERVAL = dt.timedelta(minutes=5)
THROTTLED_INTERVAL = dt.timedelta(minutes=15)
RECOVERY_GRACE = dt.timedelta(minutes=15)
STATE_FILE = "collector-state.json"
SOURCE_TEMP_FAILURE = 75
TEMPORARY_HTTP_CODES = frozenset({404, 408, 429, 500, 502, 503, 504})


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


def load_snapshot(
    league,
    newer_than=None,
    *,
    confirm_index=True,
    report_fetch_failure=False,
    on_http_error=None,
):
    def market(path):
        started = time.monotonic() if report_fetch_failure else None
        try:
            return fetch(f"market/{league}/{path}")
        except (
            URLError,
            ConnectionError,
            TimeoutError,
            http.client.IncompleteRead,
            EOFError,
        ) as exc:
            if on_http_error is not None and isinstance(exc, HTTPError):
                on_http_error(exc)
            if started is not None:
                # The only callers are the fixed index and validated page names.
                print(
                    f"{league}: market fetch failed "
                    f"(stage={path.removesuffix('.json')}, "
                    f"elapsed={time.monotonic() - started:.2f}s, error={type(exc).__name__})",
                    file=sys.stderr,
                )
            raise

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

    if newer_than is not None and stamp <= newer_than:
        return index, stamp, None
    if stamp > dt.datetime.now(dt.UTC) + dt.timedelta(minutes=2):
        raise SnapshotChanged("Market snapshot timestamp is in the future")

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
        page_stamp = snapshot_time(page.get("generated_at"))
        if page_stamp != stamp:
            if report_fetch_failure:
                print(
                    f"{league}: market generation mismatch "
                    f"(page={file}, index_at={stamp.isoformat()}, "
                    f"page_at={page_stamp.isoformat()})",
                    file=sys.stderr,
                )
            raise SnapshotRollover("Market page belongs to a different generation")
        return rows

    listings = {}
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for page in pool.map(read_page, files):
            for row in page:
                key = row.get("id") if isinstance(row, dict) else None
                if type(key) is not int and not (isinstance(key, str) and key.strip()):
                    raise SnapshotChanged("Missing or invalid market listing ID")
                if key in listings:
                    raise SnapshotChanged("Duplicate listing in market snapshot")
                listings[key] = row
    if len(listings) != total:
        raise SnapshotChanged("Market listing total did not match its index")
    if confirm_index and market("index.json") != index:
        raise SnapshotRollover("Market index changed before completion")
    return index, stamp, listings


def read_snapshot(league, newer_than=None):
    for delay in (2, 5, ROLLOVER_WAIT_SECONDS, None):
        try:
            return load_snapshot(league, newer_than)
        except HTTPError as exc:
            if delay not in (2, 5) or exc.code not in {404, 500, 502, 503, 504}:
                raise
            reason = f"HTTP {exc.code}"
        except (
            SnapshotChanged,
            UnicodeDecodeError,
            json.JSONDecodeError,
            URLError,
            ConnectionError,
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


def record(folder, league, read=read_snapshot):
    folder = pathlib.Path(folder)
    file = folder / "history.json"
    days = json.loads(file.read_text()) if file.exists() else {}
    newest = max(
        (snapshot_time(entry["time"]) for entry in days.values()), default=None
    )
    index, observed_at, listings = read(league, newest)
    if listings is None:
        print(f"{league}: source has not advanced; quotes unchanged")
        return False
    stamp = observed_at.isoformat()
    day = observed_at.date()
    groups = collections.defaultdict(list)
    unique_variant_groups = collections.defaultdict(list)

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
        unit_price = amount / count
        groups[key].append(unit_price)
        forge = row["item"].get("forged79")
        if key[1] and key[2] == "Unique" and type(forge) is int and forge in (0, 2):
            unique_variant_groups[(*key[:2], forge, currency)].append(unit_price)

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

    folder.mkdir(parents=True, exist_ok=True)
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
        # [base, unique, forge, currency, median, floor, count, near]. Keep the
        # old rows intact for existing clients and the general Market chart.
        "uniqueVariantRows": [
            summarize(key, values)
            for key, values in sorted(unique_variant_groups.items())
        ],
    }
    archive_hour(folder, snapshot, days.values())
    if not record_wayback(pathlib.Path(folder), league, observed_at, index, listings):
        print(f"{league}: retaining last valid lot observations", file=sys.stderr)
    days[str(day)] = snapshot
    file.write_text(json.dumps(days, separators=(",", ":")), encoding="utf8")
    print(stamp, len(groups), "series", len(days), "days")
    return True


def retry_not_before(error, started, received):
    """Keep the upstream Retry-After (seconds or HTTP date) across jobs."""
    fallback = started + (THROTTLED_INTERVAL if error.code == 429 else POLL_INTERVAL)
    value = error.headers.get("Retry-After") if error.headers else None
    if not value:
        return fallback
    try:
        until = (
            max(started, received) + dt.timedelta(seconds=int(value))
            if value.strip().isdigit()
            else parsedate_to_datetime(value)
        )
        if until.tzinfo is not None:
            return max(until, fallback)
    except (ValueError, TypeError, OverflowError):
        pass
    return fallback


class ScheduledReadFailed(Exception):
    """Only source-read failures may update cooldown state without quote writes."""

    def __init__(self, status, until):
        super().__init__(status)
        self.until = until


def utc_now():
    return dt.datetime.now(dt.UTC)


def collect_scheduled(folder, league, started=None, *, clock=None, recovery=False):
    """Read one generation with a persisted five-minute minimum per league."""
    root = pathlib.Path(folder)
    state_path = root / STATE_FILE
    now = clock if clock is not None else utc_now
    started = started or now()
    if state_path.exists():
        state = json.loads(state_path.read_bytes())
        if state.get("schema") != 1 or state.get("league") != league:
            raise SnapshotChanged("Invalid market collector state")
        if started < snapshot_time(state.get("notBefore")):
            print(f"{league}: cooldown until {state['notBefore']}; no requests sent")
            return 0
        # A failed read did not refresh the published prices. Let recovery
        # try again after the persisted source cooldown instead of waiting
        # for the extra grace period used for normal collection attempts.
        if (
            recovery
            and state.get("status") != "source-read-failed"
            and started < snapshot_time(state.get("attemptAt")) + RECOVERY_GRACE
        ):
            print(f"{league}: recent collection attempt; no recovery requests sent")
            return 0

    def read_once(requested_league, newer_than):
        retry_at = started + POLL_INTERVAL
        retry_lock = Lock()

        def remember_http_error(exc):
            if exc.code not in TEMPORARY_HTTP_CODES:
                return
            nonlocal retry_at
            until = retry_not_before(exc, started, now())
            with retry_lock:
                retry_at = max(retry_at, until)

        try:
            # Every returned page must attest the index generation and account
            # for the indexed total. Keep a coherent observation even if the
            # upstream advances immediately after it; never poll the index twice.
            return load_snapshot(
                requested_league,
                newer_than,
                confirm_index=False,
                report_fetch_failure=True,
                on_http_error=remember_http_error,
            )
        except HTTPError as exc:
            if exc.code not in TEMPORARY_HTTP_CODES:
                raise
            raise ScheduledReadFailed(f"source-http-{exc.code}", retry_at) from exc
        except (
            SnapshotChanged,
            UnicodeDecodeError,
            json.JSONDecodeError,
            URLError,
            ConnectionError,
            TimeoutError,
            http.client.IncompleteRead,
            gzip.BadGzipFile,
            brotli.error,
            zlib.error,
            EOFError,
        ) as exc:
            print(
                f"{requested_league}: market read rejected ({type(exc).__name__})",
                file=sys.stderr,
            )
            # Ordered page processing can surface a timeout before a later
            # page that already received an HTTP cooldown. Running reads have
            # finished by the time the executor propagates the first failure.
            raise ScheduledReadFailed("source-read-failed", retry_at) from exc

    code = 0
    until = started + POLL_INTERVAL
    try:
        status = "published" if record(root, league, read=read_once) else "unchanged"
    except ScheduledReadFailed as exc:
        status, until, code = str(exc), exc.until, SOURCE_TEMP_FAILURE
    root.mkdir(parents=True, exist_ok=True)
    state = {
        "schema": 1,
        "league": league,
        "status": status,
        "attemptAt": started.isoformat(),
        "notBefore": until.isoformat(),
    }
    pending = state_path.with_suffix(".tmp")
    pending.write_text(json.dumps(state, separators=(",", ":")) + "\n", encoding="utf8")
    pending.replace(state_path)
    print(f"{league}: {status}; next repair or capture at {until.isoformat()}")
    return code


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
    elif len(sys.argv) == 4 and sys.argv[1] in {"--scheduled", "--recover"}:
        root, league = pathlib.Path(sys.argv[2]), sys.argv[3]
        if not re.fullmatch(r"[a-z0-9]+-(sc|hc)-trade", league):
            raise ValueError("Invalid public trade league")
        sys.exit(
            collect_scheduled(
                root if league == "bt1-sc-trade" else root / "leagues" / league,
                league,
                recovery=sys.argv[1] == "--recover",
            )
        )
    else:
        root = pathlib.Path(sys.argv[1])
        leagues = sys.argv[2:] or active_leagues()
        for league in leagues:
            if not re.fullmatch(r"[a-z0-9]+-(sc|hc)-trade", league):
                raise ValueError("Invalid public trade league")
            record(
                root if league == "bt1-sc-trade" else root / "leagues" / league, league
            )
