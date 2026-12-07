import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

from capture_requests import CaptureRequests, wait_for_game_focus
from clipboard_item import fresh_text


class PriceCheckRequests(unittest.TestCase):
    def setUp(self):
        self.now = 0.0
        self.enqueue = Mock()
        self.requests = CaptureRequests(self.enqueue, now=lambda: self.now)
        self.notify = Mock()

    def prepare(self):
        self.assertTrue(self.requests.request())
        self.requests.prepare(self.notify)
        return self.notify.call_args.args[0]

    def test_hotkey_burst_cannot_queue_or_interrupt_a_live_scan(self):
        self.assertTrue(self.requests.request())
        for _ in range(10):
            self.assertFalse(self.requests.request())
        self.requests.prepare(self.notify)
        self.assertFalse(self.requests.request())

        def scan():
            for _ in range(10):
                self.assertFalse(self.requests.request())

        token = self.notify.call_args.args[0]
        self.requests.complete(token, scan)
        self.enqueue.assert_called_once()
        self.assertTrue(self.requests.request())

    def test_lost_reply_does_not_block_the_next_scan_or_accept_a_late_reply(self):
        old = self.prepare()
        self.now += 1.01
        self.requests.expire()
        new = self.prepare()
        self.assertNotEqual(old, new)
        scan = Mock()
        self.requests.complete(old, scan)
        scan.assert_not_called()
        self.requests.complete(new, scan)
        self.requests.complete(new, scan)
        scan.assert_called_once()
        self.assertTrue(self.requests.request())

    def test_scan_error_does_not_lock_the_hotkey(self):
        token = self.prepare()
        with self.assertRaises(RuntimeError):
            self.requests.complete(token, Mock(side_effect=RuntimeError("copy failed")))
        self.assertTrue(self.requests.request())

    def test_failed_prepare_does_not_lock_the_hotkey(self):
        self.assertTrue(self.requests.request())
        with self.assertRaises(OSError):
            self.requests.prepare(Mock(side_effect=OSError("closed pipe")))
        self.assertTrue(self.requests.request())


class PriceCheckFocusHandoff(unittest.TestCase):
    def setUp(self):
        self.now = 0.0

    def wait(self, focused):
        def sleep(seconds):
            self.now += seconds

        return wait_for_game_focus(focused, now=lambda: self.now, sleep=sleep)

    def test_existing_game_focus_needs_no_delay(self):
        self.assertTrue(self.wait(lambda: True))
        self.assertEqual(self.now, 0.0)

    def test_waits_for_game_focus_that_returns_after_old_deadline(self):
        self.assertTrue(self.wait(lambda: self.now >= 0.48))
        self.assertAlmostEqual(self.now, 0.48)

    def test_never_waits_indefinitely_when_another_window_stays_in_front(self):
        self.assertFalse(self.wait(lambda: False))
        self.assertAlmostEqual(self.now, 0.75)

    def test_no_copy_when_focus_changed_since_the_capture_was_prepared(self):
        user = Mock()
        user.GetForegroundWindow.return_value = 22
        diagnostics = {}
        self.assertIsNone(fresh_text(user, "Ctrl+D", diagnostics, expected_hwnd=11))
        self.assertEqual(diagnostics["detail"], "foreground-lost")
        user.GetClipboardSequenceNumber.assert_not_called()
        user.keybd_event.assert_not_called()

    def test_no_copy_when_focus_changes_while_checking_modifier_keys(self):
        user = Mock()
        user.GetForegroundWindow.side_effect = [11, 22]
        user.GetAsyncKeyState.return_value = 0
        diagnostics = {}
        self.assertIsNone(fresh_text(user, "Ctrl+D", diagnostics, expected_hwnd=11))
        self.assertEqual(diagnostics["detail"], "foreground-lost")
        user.keybd_event.assert_not_called()
        user.OpenClipboard.assert_not_called()


if __name__ == "__main__":
    unittest.main()
