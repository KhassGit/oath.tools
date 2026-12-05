"""Small conditional reads and bounded recovery for the public market feed."""

import gzip
import http.client
import json
import time
import zlib
from concurrent.futures import FIRST_COMPLETED, wait
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from io import BytesIO
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import brotli

MARKET_INTERVAL = 300
PAGE_RETRY_DELAYS = (2, 5)
PAGE_PARALLELISM = 6
MAX_WIRE_BYTES = 16 * 1024 * 1024
MAX_JSON_BYTES = 32 * 1024 * 1024


def decode_market_json(payload, encoding):
    if len(payload) > MAX_WIRE_BYTES:
        raise ValueError("Market response too large")
    if encoding == "br":
        decoder = brotli.Decompressor()
        decoded = bytearray()
        for start in range(0, len(payload), 4096):
            decoded.extend(decoder.process(payload[start : start + 4096]))
            if len(decoded) > MAX_JSON_BYTES:
                raise ValueError("Market JSON too large")
        if not decoder.is_finished():
            raise EOFError("Incomplete Brotli market response")
        payload = decoded
    elif encoding == "gzip":
        with gzip.GzipFile(fileobj=BytesIO(payload)) as source:
            payload = source.read(MAX_JSON_BYTES + 1)
    elif encoding not in ("", "identity"):
        raise ValueError("Unsupported market content encoding")
    if len(payload) > MAX_JSON_BYTES:
        raise ValueError("Market JSON too large")
    return json.loads(payload)


class MarketTransport:
    def __init__(self, base_url):
        self.base_url = base_url
        self.validators = {}

    def get(self, file):
        metadata = file == "leagues.json" or file.endswith("/index.json")
        previous = self.validators.get(file) if metadata else None
        headers = {"Accept-Encoding": "gzip, br"}
        if previous:
            validators, _ = previous
            headers.update(validators)
        request = Request(self.base_url + file, headers=headers)
        try:
            with urlopen(request, timeout=12) as response:
                body = decode_market_json(
                    response.read(MAX_WIRE_BYTES + 1),
                    response.headers.get("Content-Encoding", "").strip().lower(),
                )
                if metadata:
                    validators = {}
                    if etag := response.headers.get("ETag"):
                        validators["If-None-Match"] = etag
                    elif modified := response.headers.get("Last-Modified"):
                        validators["If-Modified-Since"] = modified
                    if validators:
                        self.validators[file] = (validators, body)
                    else:
                        self.validators.pop(file, None)
                return body
        except HTTPError as exc:
            if previous and exc.code == 304:
                exc.close()
                return previous[1]
            raise


def retry_after(exc, now=None):
    if not isinstance(exc, HTTPError) or exc.headers is None:
        return None
    raw = exc.headers.get("Retry-After", "").strip()
    if not raw:
        return None
    if raw.isascii() and raw.isdigit() and len(raw) <= 10:
        return int(raw)
    try:
        until = parsedate_to_datetime(raw)
        if until.tzinfo is not None:
            return max(0, (until - (now or datetime.now(UTC))).total_seconds())
    except (ValueError, TypeError, OverflowError):
        pass
    return None


def next_refresh_at(started, failed_at=None, error=None):
    """Schedule an index read by the feed cadence, never by page retry timing."""
    regular = started + MARKET_INTERVAL
    if failed_at is None:
        return regular
    delay = retry_after(error)
    if isinstance(error, HTTPError) and error.code == 429:
        delay = max(delay or 0, MARKET_INTERVAL)
    return max(regular, failed_at + delay) if delay is not None else regular


def transient_page_error(exc):
    if isinstance(exc, HTTPError):
        # Do not keep requesting pages after throttling or when the provider
        # explicitly asks us to wait. The scheduler handles Retry-After.
        return exc.code in {404, 408, 500, 502, 503, 504} and retry_after(exc) is None
    return isinstance(
        exc,
        (
            TimeoutError,
            ConnectionError,
            URLError,
            http.client.IncompleteRead,
            UnicodeDecodeError,
            json.JSONDecodeError,
            gzip.BadGzipFile,
            brotli.error,
            zlib.error,
            EOFError,
        ),
    )


def fetch_pages(files, read_page, pool):
    """Retry only failed pages of an already selected generation."""
    pages = {}
    pending = list(files)

    def fill(active, waiting):
        while len(active) < PAGE_PARALLELISM and (file := next(waiting, None)):
            active[pool.submit(read_page, file)] = file

    for attempt_number in range(len(PAGE_RETRY_DELAYS) + 1):
        next_pending = []
        active = {}
        waiting = iter(pending)
        fill(active, waiting)
        try:
            while active:
                done, _ = wait(active, return_when=FIRST_COMPLETED)
                for future in done:
                    file = active.pop(future)
                    try:
                        pages[file] = future.result()
                    except Exception as error:
                        if attempt_number == len(
                            PAGE_RETRY_DELAYS
                        ) or not transient_page_error(error):
                            raise
                        next_pending.append(file)
                fill(active, waiting)
        finally:
            for future in active:
                future.cancel()
        if not next_pending:
            return [pages[file] for file in files]
        pending = next_pending
        time.sleep(PAGE_RETRY_DELAYS[attempt_number])
    raise AssertionError("unreachable market retry state")
