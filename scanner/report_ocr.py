"""One private, prepared Windows OCR request. No image is read during preparation."""

import base64
import json
import subprocess
import threading
import time
from concurrent.futures import Future
from pathlib import Path

SCRIPT = Path(__file__).with_name("ocr.ps1")
SCAN_TIMEOUT = 5
READY = b"ready"


class PreparedReportOcr:
    def __init__(self):
        self.process = None
        self.ready = None

    def prepare(self):
        if self.process is not None:
            return
        try:
            self.process = subprocess.Popen(
                [
                    "powershell.exe",
                    "-NoProfile",
                    "-NonInteractive",
                    "-ExecutionPolicy",
                    "Bypass",
                    "-File",
                    str(SCRIPT),
                    "-Memory",
                ],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                creationflags=0x08000000,
            )
        except OSError:
            return
        process = self.process
        self.ready = Future()
        ready = self.ready

        def read_ready():
            try:
                ready.set_result(process.stdout.readline().strip() == READY)
            except (OSError, ValueError):
                ready.set_result(False)

        threading.Thread(target=read_ready, daemon=True).start()

    def close(self):
        process = self.process
        self.process, self.ready = None, None
        if process is not None:
            if process.poll() is None:
                process.kill()
            process.wait()
            for pipe in (process.stdin, process.stdout, process.stderr):
                pipe.close()

    def recognize(self, *, png):
        started = time.monotonic()
        self.prepare()
        process, ready = self.process, self.ready
        if process is None:
            raise OSError("Windows OCR could not start")
        try:
            try:
                available = ready.result(
                    timeout=max(0, SCAN_TIMEOUT - (time.monotonic() - started))
                )
            except TimeoutError:
                raise subprocess.TimeoutExpired(process.args, SCAN_TIMEOUT) from None
            if not available:
                raise RuntimeError("Windows OCR could not initialize")
            output, error = process.communicate(
                base64.b64encode(png) + b"\n",
                timeout=max(0.01, SCAN_TIMEOUT - (time.monotonic() - started)),
            )
            if process.returncode:
                raise RuntimeError(error.decode(errors="replace")[-450:])
            return json.loads(output.decode("utf-8-sig"))
        finally:
            self.close()
