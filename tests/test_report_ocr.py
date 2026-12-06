import os
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

from report_ocr import PreparedReportOcr

ECHO_PROCESS = """
import base64, json, sys
print("ready", flush=True)
data = base64.b64decode(sys.stdin.buffer.readline())
print(json.dumps([{"text": data.decode()}]))
"""
SPAWN = subprocess.Popen


class ReportOcrTests(unittest.TestCase):
    def setUp(self):
        self.ocr = PreparedReportOcr()
        self.addCleanup(self.ocr.close)

    def fake_process(self, script):
        def start(_, **kwargs):
            kwargs.pop("creationflags")
            return SPAWN(
                [sys.executable, "-u", "-c", script],
                env={**os.environ, "PYTHONUTF8": "1"},
                **kwargs,
            )

        return patch("report_ocr.subprocess.Popen", side_effect=start)

    def test_idle_process_reads_nothing_until_scan_and_is_consumed_once(self):
        with self.fake_process(ECHO_PROCESS) as start:
            self.ocr.prepare()
            process = self.ocr.process
            self.assertTrue(self.ocr.ready.result(timeout=5))
            self.ocr.prepare()
            self.assertIsNone(process.poll())
            self.assertEqual(
                self.ocr.recognize(png=b"only on demand"), [{"text": "only on demand"}]
            )
            self.assertIsNone(self.ocr.process)
            self.assertEqual(start.call_count, 1)
            self.assertEqual(self.ocr.recognize(png=b"other"), [{"text": "other"}])
            self.assertEqual(start.call_count, 2)

    def test_prepared_process_stops_on_close_without_an_image(self):
        with self.fake_process(ECHO_PROCESS):
            self.ocr.prepare()
            process = self.ocr.process
            self.assertTrue(self.ocr.ready.result(timeout=5))
            self.ocr.close()
            self.assertIsNotNone(process.poll())
            self.assertIsNone(self.ocr.process)

    def test_missing_readiness_and_timeout_retire_the_process(self):
        with self.fake_process("raise SystemExit(2)"):
            with self.assertRaises(RuntimeError):
                self.ocr.recognize(png=b"no OCR")
            self.assertIsNone(self.ocr.process)
        with (
            self.fake_process("import time; time.sleep(2)"),
            patch("report_ocr.SCAN_TIMEOUT", 0.1),
            self.assertRaises(subprocess.TimeoutExpired),
        ):
            self.ocr.recognize(png=b"no OCR")
        self.assertIsNone(self.ocr.process)


if __name__ == "__main__":
    unittest.main()
