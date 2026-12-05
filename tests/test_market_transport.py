import gzip
import json
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from email.utils import format_datetime
from io import BytesIO
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))
import brotli
import market_transport as market

INDEX = "market/am2-sc-trade/index.json"


def http_error(status, headers=None):
    return HTTPError(
        "https://example.test/market", status, "fixture", headers or {}, None
    )


def reply(body, headers=None):
    payload = json.dumps(body).encode()
    if (headers or {}).get("Content-Encoding") == "gzip":
        payload = gzip.compress(payload)
    if (headers or {}).get("Content-Encoding") == "br":
        payload = brotli.compress(payload)
    response = BytesIO(payload)
    response.headers = headers or {}
    return response


class MarketTransport(unittest.TestCase):
    def test_metadata_304_reuses_last_body_without_a_second_parse(self):
        client = market.MarketTransport("https://example.test/")
        body = {"files": ["page-1.json"]}
        with patch.object(
            market,
            "urlopen",
            side_effect=[
                reply(body, {"ETag": 'W/"edition-1"', "Content-Encoding": "gzip"}),
                http_error(304),
            ],
        ) as send:
            self.assertEqual(client.get(INDEX), body)
            self.assertEqual(client.get(INDEX), body)
        first, second = [call.args[0] for call in send.call_args_list]
        self.assertIsNone(first.get_header("If-none-match"))
        self.assertEqual(second.get_header("If-none-match"), 'W/"edition-1"')
        self.assertEqual(second.get_header("Accept-encoding"), "gzip, br")
        self.assertEqual(send.call_args.kwargs["timeout"], 12)

    def test_brotli_market_index_and_page_use_same_decoder(self):
        client = market.MarketTransport("https://example.test/")
        body = {"files": ["page-1.json"]}
        page = {"listings": [{"base": "onyx_amulet"}]}
        with patch.object(
            market,
            "urlopen",
            side_effect=[
                reply(body, {"Content-Encoding": "br"}),
                reply(page, {"Content-Encoding": "br"}),
            ],
        ):
            self.assertEqual(client.get(INDEX), body)
            self.assertEqual(client.get("market/am2-sc-trade/page-1.json"), page)

    def test_brotli_truncation_retries_but_not_unsupported_or_excessive_content(self):
        payload = brotli.compress(b'{"listings": []}')
        with self.assertRaises((brotli.error, EOFError)) as incomplete:
            market.decode_market_json(payload[:-1], "br")
        self.assertTrue(market.transient_page_error(incomplete.exception))
        with self.assertRaises(ValueError):
            market.decode_market_json(b"", "unknown")
        with patch.object(market, "MAX_JSON_BYTES", 5), self.assertRaises(ValueError):
            market.decode_market_json(payload, "br")

    def test_metadata_without_etag_uses_last_modified_but_pages_do_not(self):
        client = market.MarketTransport("https://example.test/")
        modified = "Sat, 05 Dec 2026 18:15:00 GMT"
        with patch.object(
            market,
            "urlopen",
            side_effect=[reply({}, {"Last-Modified": modified}) for _ in range(4)],
        ) as send:
            client.get(INDEX)
            client.get(INDEX)
            client.get("market/am2-sc-trade/page-1.json")
            client.get("market/am2-sc-trade/page-1.json")
        self.assertEqual(
            send.call_args_list[1].args[0].get_header("If-modified-since"), modified
        )
        self.assertIsNone(
            send.call_args_list[-1].args[0].get_header("If-modified-since")
        )

    def test_only_failed_page_is_retried_and_successful_pages_keep_order(self):
        first, second = (
            Mock(side_effect=[json.JSONDecodeError("fixture", "", 0), [1]]),
            Mock(return_value=[2]),
        )
        with ThreadPoolExecutor(2) as pool, patch.object(market.time, "sleep") as pause:
            result = market.fetch_pages(
                ["a", "b"], lambda file: {"a": first, "b": second}[file](), pool
            )
        self.assertEqual(result, [[1], [2]])
        self.assertEqual((first.call_count, second.call_count), (2, 1))
        pause.assert_called_once_with(2)

    def test_throttle_stops_more_page_requests_and_does_not_retry(self):
        denied = Mock(side_effect=http_error(429))
        with (
            ThreadPoolExecutor(market.PAGE_PARALLELISM) as pool,
            patch.object(market.time, "sleep") as pause,
            self.assertRaises(HTTPError),
        ):
            market.fetch_pages([str(i) for i in range(10)], denied, pool)
        self.assertLessEqual(denied.call_count, market.PAGE_PARALLELISM)
        pause.assert_not_called()

    def test_api_cadence_and_server_cooldowns(self):
        self.assertEqual(market.next_refresh_at(10), 310)
        self.assertEqual(market.next_refresh_at(10, 25, http_error(502)), 310)
        self.assertEqual(market.next_refresh_at(10, 25, http_error(429)), 325)
        self.assertEqual(
            market.next_refresh_at(10, 25, http_error(503, {"Retry-After": "600"})), 625
        )
        now = datetime(2026, 12, 5, 18, tzinfo=UTC)
        when = format_datetime(now + timedelta(minutes=10), usegmt=True)
        self.assertEqual(
            market.retry_after(http_error(503, {"Retry-After": when}), now), 600
        )


if __name__ == "__main__":
    unittest.main()
