import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

import clipboard_item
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

    def test_expiry_notifies_once_and_never_completes_the_expired_token(self):
        expired = Mock()
        self.requests = CaptureRequests(
            self.enqueue, now=lambda: self.now, on_expired=expired
        )
        old = self.prepare()
        self.now += 1.01
        scan = Mock()
        self.requests.complete(old, scan)
        self.requests.expire()
        expired.assert_called_once_with(old)
        scan.assert_not_called()
        new = self.prepare()
        self.requests.complete(old, scan)
        self.requests.complete(new, scan)
        scan.assert_called_once()
        expired.assert_called_once_with(old)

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


class PriceCheckClipboardTiming(unittest.TestCase):
    def setUp(self):
        self.now = 0.0
        self.user = Mock()
        self.user.GetForegroundWindow.return_value = 11
        self.user.GetAsyncKeyState.return_value = 0
        self.user.GetClipboardSequenceNumber.return_value = 40
        self.user.OpenClipboard.return_value = True
        self.user.GetClipboardOwner.return_value = 11
        self.user.IsClipboardFormatAvailable.return_value = True
        self.user.GetClipboardData.return_value = 123
        self.user.GetWindowThreadProcessId.side_effect = lambda hwnd, ptr: setattr(
            ptr._obj, "value", hwnd
        )
        self.kernel = Mock()
        self.kernel.GlobalSize.return_value = 24
        self.kernel.GlobalLock.return_value = 456
        self.copy = Mock(return_value="New item")
        self.diagnostics = {}

    def sleep(self, seconds):
        self.now += seconds

    def capture(self, binding="Ctrl+D"):
        with (
            patch.object(clipboard_item.time, "monotonic", lambda: self.now),
            patch.object(clipboard_item.time, "sleep", self.sleep),
            patch.object(clipboard_item.ctypes, "wstring_at", self.copy),
            patch.object(
                clipboard_item.ctypes,
                "windll",
                SimpleNamespace(kernel32=self.kernel),
                create=True,
            ),
        ):
            return fresh_text(self.user, binding, self.diagnostics, expected_hwnd=11)

    def changed_at(self, seconds):
        self.user.GetClipboardSequenceNumber.side_effect = lambda: (
            40 + (self.now >= seconds)
        )

    def test_reads_a_fresh_game_copy_that_arrives_after_the_old_deadline(self):
        self.changed_at(0.39)
        self.assertEqual(self.capture(), "New item")
        self.user.GetClipboardData.assert_called_once_with(13)
        self.user.CloseClipboard.assert_called_once()
        self.kernel.GlobalUnlock.assert_called_once_with(123)

    def test_releases_shortcut_modifier_before_copying_once(self):
        self.user.GetAsyncKeyState.side_effect = lambda key: (
            0x8000 if key == 0x10 and self.now < 0.11 else 0
        )
        self.changed_at(0.22)
        self.assertEqual(self.capture("Shift+D"), "New item")
        self.assertEqual(
            [call.args for call in self.user.keybd_event.call_args_list],
            [(0x11, 0, 0, 0), (0x43, 0, 0, 0), (0x43, 0, 2, 0), (0x11, 0, 2, 0)],
        )

    def test_does_not_read_old_or_foreign_clipboard_contents(self):
        self.assertIsNone(self.capture())
        self.user.GetClipboardData.assert_not_called()
        self.assertEqual(self.diagnostics.get("detail"), "no-fresh-clipboard")
        self.changed_at(self.now + 0.05)
        self.user.GetClipboardOwner.return_value = 31
        self.assertIsNone(self.capture())
        self.user.GetClipboardData.assert_not_called()
        self.assertEqual(self.diagnostics.get("detail"), "clipboard-owner-mismatch")
        self.user.CloseClipboard.assert_called_once()

    def test_waits_through_brief_lock_and_allows_next_capture(self):
        self.changed_at(0.06)
        self.user.OpenClipboard.side_effect = lambda _: self.now >= 0.34
        self.assertEqual(self.capture(), "New item")
        self.assertGreater(self.user.OpenClipboard.call_count, 1)
        self.changed_at(self.now + 0.06)
        self.assertEqual(self.capture(), "New item")
        self.assertEqual(self.user.CloseClipboard.call_count, 2)

    def test_focus_loss_while_waiting_for_modifier_prevents_copy(self):
        self.user.GetAsyncKeyState.side_effect = lambda key: (
            0x8000 if key == 0x10 else 0
        )
        self.user.GetForegroundWindow.side_effect = lambda: (
            11 if self.now < 0.04 else 22
        )
        self.assertIsNone(self.capture("Shift+D"))
        self.assertEqual(self.diagnostics.get("detail"), "foreground-lost")
        self.user.keybd_event.assert_not_called()

    def test_waits_until_a_fresh_game_copy_offers_text(self):
        self.changed_at(0.04)
        self.user.IsClipboardFormatAvailable.side_effect = lambda _: self.now >= 0.32
        self.assertEqual(self.capture(), "New item")
        self.user.GetClipboardData.assert_called_once_with(13)
        self.assertGreater(self.user.CloseClipboard.call_count, 1)

    def test_focus_loss_during_acquisition_never_reads_text(self):
        self.changed_at(0.04)

        def lock(_):
            self.user.GetForegroundWindow.return_value = 22
            return 456

        self.kernel.GlobalLock.side_effect = lock
        self.assertIsNone(self.capture())
        self.assertEqual(self.diagnostics.get("detail"), "foreground-lost")
        self.copy.assert_not_called()
        self.user.CloseClipboard.assert_called_once()
        self.kernel.GlobalUnlock.assert_called_once_with(123)

    def test_still_held_modifier_fails_within_a_bounded_time(self):
        self.user.GetAsyncKeyState.side_effect = lambda key: (
            0x8000 if key == 0x12 else 0
        )
        self.assertIsNone(self.capture("Alt+D"))
        self.assertEqual(self.diagnostics.get("detail"), "modifier-held")
        self.assertLess(self.now, 0.5)
        self.user.keybd_event.assert_not_called()


if __name__ == "__main__":
    unittest.main()
