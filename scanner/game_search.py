"""Apply a user-reviewed query to the visible Settler Wagon Market Buy form."""

import ctypes
import time
from ctypes import wintypes
from pathlib import Path
from tempfile import TemporaryDirectory

import pricecheck as p
from game_market_form import fill_reviewed_form, market_fields
from PIL import ImageGrab


class Key(ctypes.Structure):
    _fields_ = [
        ("vk", wintypes.WORD),
        ("scan", wintypes.WORD),
        ("flags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("extra", ctypes.c_size_t),
    ]


class Mouse(ctypes.Structure):
    _fields_ = [
        ("x", wintypes.LONG),
        ("y", wintypes.LONG),
        ("data", wintypes.DWORD),
        ("flags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("extra", ctypes.c_size_t),
    ]


class Payload(ctypes.Union):
    _fields_ = [("key", Key), ("mouse", Mouse)]


class Input(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("payload", Payload)]


def type_text(text, hwnd, still_current):
    encoded = text.encode("utf-16-le")
    for offset in range(0, len(encoded), 2):
        unit = int.from_bytes(encoded[offset : offset + 2], "little")
        if not still_current() or p.user.GetForegroundWindow() != hwnd:
            return False
        events = (Input * 2)(
            *(Input(1, Payload(key=Key(0, unit, flag, 0, 0))) for flag in (4, 6))
        )
        if p.user.SendInput(2, events, ctypes.sizeof(Input)) != 2:
            return False
        time.sleep(0.035)
    return True


def is_game_window(hwnd):
    pid = wintypes.DWORD()
    ctypes.windll.user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    kernel = ctypes.windll.kernel32
    kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.QueryFullProcessImageNameW.argtypes = [
        wintypes.HANDLE,
        wintypes.DWORD,
        wintypes.LPWSTR,
        ctypes.POINTER(wintypes.DWORD),
    ]
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    handle = kernel.OpenProcess(0x1000, False, pid.value)
    if not handle:
        return False
    try:
        path = ctypes.create_unicode_buffer(32768)
        size = wintypes.DWORD(len(path))
        return (
            kernel.QueryFullProcessImageNameW(handle, 0, path, ctypes.byref(size))
            and Path(path.value).name.casefold() == "brokenoath-win64-shipping.exe"
        )
    finally:
        kernel.CloseHandle(handle)


def focus_market_window():
    user = p.user
    windows = []
    enum_proc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    @enum_proc
    def find_game(window, _):
        title = ctypes.create_unicode_buffer(256)
        if user.IsWindowVisible(window):
            user.GetWindowTextW(window, title, len(title))
            if title.value.strip().casefold() == "broken oath" and is_game_window(
                window
            ):
                windows.append(window)
                return False
        return True

    user.EnumWindows(find_game, 0)
    hwnd = windows[0] if windows else None
    if not hwnd:
        return None
    if user.IsIconic(hwnd):
        user.ShowWindow(hwnd, 9)  # SW_RESTORE
    if user.GetForegroundWindow() != hwnd:
        foreground = user.GetForegroundWindow()
        other = user.GetWindowThreadProcessId(foreground, None) if foreground else 0
        current = ctypes.windll.kernel32.GetCurrentThreadId()
        attached = (
            other and other != current and user.AttachThreadInput(current, other, True)
        )
        try:
            user.SetForegroundWindow(hwnd)
        finally:
            if attached:
                user.AttachThreadInput(current, other, False)
    for _ in range(12):
        if user.GetForegroundWindow() == hwnd:
            return hwnd
        time.sleep(0.05)
    return None


def replace_text(text, hwnd, still_current):
    if not still_current() or p.user.GetForegroundWindow() != hwnd:
        return False
    events = (Input * 4)(
        *(
            Input(1, Payload(key=Key(vk, 0, flag, 0, 0)))
            for vk, flag in ((0x11, 0), (0x41, 0), (0x41, 2), (0x11, 2))
        )
    )
    if p.user.SendInput(4, events, ctypes.sizeof(Input)) != 4:
        return False
    if text:
        return type_text(text, hwnd, still_current)
    if not still_current() or p.user.GetForegroundWindow() != hwnd:
        return False
    backspace = (Input * 2)(
        *(Input(1, Payload(key=Key(0x08, 0, flag, 0, 0))) for flag in (0, 2))
    )
    return p.user.SendInput(2, backspace, ctypes.sizeof(Input)) == 2


def apply(name, mods, *, submit=True, deadline=0):
    def still_current():
        return time.time_ns() // 1_000_000 < deadline

    if not still_current():
        return "unavailable"
    hwnd = focus_market_window()
    if not hwnd:
        return "open-required"
    p.user.WindowFromPoint.argtypes = [wintypes.POINT]
    p.user.WindowFromPoint.restype = wintypes.HWND
    p.user.GetAncestor.argtypes = [wintypes.HWND, wintypes.UINT]
    p.user.GetAncestor.restype = wintypes.HWND
    rect = wintypes.RECT()
    if not p.user.GetWindowRect(hwnd, ctypes.byref(rect)):
        return "open-required"
    bounds = (rect.left, rect.top, rect.right, rect.bottom)

    def form_unchanged():
        current = wintypes.RECT()
        return (
            still_current()
            and p.user.GetForegroundWindow() == hwnd
            and p.user.GetWindowRect(hwnd, ctypes.byref(current))
            and (current.left, current.top, current.right, current.bottom) == bounds
        )

    def click(field):
        _, x, y = field
        point = wintypes.POINT(int(rect.left + x + 3), int(rect.top + y + 4))
        if (
            not form_unchanged()
            or p.user.GetAncestor(p.user.WindowFromPoint(point), 2) != hwnd
        ):
            return False
        if not p.user.SetCursorPos(point.x, point.y):
            return False
        if (
            not form_unchanged()
            or p.user.GetAncestor(p.user.WindowFromPoint(point), 2) != hwnd
        ):
            return False
        p.user.mouse_event(2, 0, 0, 0, 0)
        p.user.mouse_event(4, 0, 0, 0, 0)
        time.sleep(0.13)
        return form_unchanged()

    with TemporaryDirectory() as directory:
        path = Path(directory) / "market.png"

        form_seen = False

        def read():
            nonlocal form_seen
            if not form_unchanged():
                return {}
            # Move the hover tooltip away before reading the form.
            p.user.SetCursorPos(rect.left + 32, rect.top + 64)
            time.sleep(0.15)
            if not form_unchanged():
                return {}
            try:
                ImageGrab.grab(bounds, all_screens=True).save(path)
                lines = p.recognize(path)
            except (OSError, ValueError):
                return {}
            fields = market_fields(lines) if form_unchanged() else {}
            form_seen |= "name" in fields and "mods" in fields
            return fields

        filled, submitted = fill_reviewed_form(
            (("mods", mods), ("name", name)),
            read,
            click,
            lambda value: replace_text(value, hwnd, still_current),
            submit=submit,
            reset=True,
        )
        if submitted:
            return "submitted"
        if filled:
            return "manual-submit"
        return "failed" if form_seen else "open-required"
