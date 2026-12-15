"""Allow only one Price Check capture from keypress through clipboard read."""

import threading
import time


def wait_for_game_focus(focused, *, now=time.monotonic, sleep=time.sleep):
    """Allow a brief Windows focus handoff without activating another window."""
    deadline = now() + 0.75
    while not focused():
        remaining = deadline - now()
        if remaining <= 0:
            return False
        sleep(min(0.01, remaining))
    return now() <= deadline


class CaptureRequests:
    def __init__(self, enqueue, now=time.monotonic, timeout=1.0, *, on_expired=None):
        self._enqueue = enqueue
        self._now = now
        self._timeout = timeout
        self._on_expired = on_expired
        self._busy = threading.Lock()
        self._next_id = 0
        self._pending = None

    def request(self):
        # Called from the hotkey thread: never queue presses behind a live scan.
        if not self._busy.acquire(blocking=False):
            return False
        try:
            self._enqueue()
        except BaseException:
            self._busy.release()
            raise
        return True

    def prepare(self, notify):
        self._next_id += 1
        self._pending = (self._next_id, self._now() + self._timeout)
        try:
            notify(self._next_id)
        except BaseException:
            self._pending = None
            self._busy.release()
            raise

    def expire(self):
        # Everything except request() runs on the scanner event-loop thread.
        if self._pending is not None and self._now() >= self._pending[1]:
            token, _ = self._pending
            self._pending = None
            self._busy.release()
            if self._on_expired is not None:
                self._on_expired(token)

    def complete(self, token, scan):
        self.expire()
        if self._pending is None or token != self._pending[0]:
            return
        self._pending = None
        try:
            scan()
        finally:
            self._busy.release()
