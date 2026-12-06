"""Packaged GUI check of the no-identity report path. Never submits a report."""

import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright

from check_windows_release import verify_release


def cdp_port(profile, proc):
    end = time.monotonic() + 40
    while time.monotonic() < end and proc.poll() is None:
        try:
            port = int((profile / "DevToolsActivePort").read_text().splitlines()[0])
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=1) as resp:
                if any(p["type"] == "page" for p in json.load(resp)):
                    return port
        except (OSError, ValueError, IndexError):
            pass
        time.sleep(0.25)
    raise RuntimeError(f"No packaged page (exit={proc.poll()})")


def check(browser, evidence):
    page = browser.contexts[0].pages[0]
    panel = page.locator(".scan-diagnostic")
    try:
        expect(panel).to_be_visible(timeout=35000)
        expect(panel.locator("input, textarea")).to_have_count(0)
        expect(panel.get_by_text("For this report:", exact=False)).to_have_count(0)
        button = panel.get_by_role("button", name="Report a problem", exact=True)
        expect(button).to_be_visible()
        expect(button).to_be_enabled()
        page.screenshot(path=str(evidence / "failed-scan-report-button-en.png"))
        button.click()
        expect(page.get_by_text("Item not read. Hover the item and press Ctrl+D again.")).to_be_visible()
        expect(page.get_by_text("Report received.", exact=True)).to_have_count(0)
        page.screenshot(path=str(evidence / "failed-scan-retry-en.png"))
    except Exception:
        page.screenshot(path=str(evidence / "diagnostic-en.png"))
        raise


def main(assets, evidence):
    evidence.mkdir(parents=True, exist_ok=True)
    verify_release(assets, "1.4.257")
    with tempfile.TemporaryDirectory(prefix="oath-report-qa-") as directory:
        root = Path(directory)
        with ZipFile(assets / "oath.tools-Windows-x64.zip") as release:
            release.extractall(root / "build")
        exe = root / "build" / "oath.tools" / "oath.tools.exe"
        profile, saved, bitmap = root / "profile", root / "Saved", root / "unknown.png"
        for folder in (profile, saved / "SaveGames", saved / "Logs"):
            folder.mkdir(parents=True, exist_ok=True)
        (profile / "language.txt").write_text("en", encoding="utf-8")
        font = ImageFont.truetype(str(Path(os.environ["WINDIR"]) / "Fonts" / "segoeui.ttf"), 32)
        with Image.new("RGB", (880, 204), "#191d24") as image:
            ImageDraw.Draw(image).text((24, 16), "Synthetic unknown display text", font=font, fill="white")
            image.save(bitmap)
        with (evidence / "boot.log").open("wb") as log:
            proc = subprocess.Popen(
                [str(exe), "--test-windows", f"--user-data-dir={profile}",
                 "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0",
                 f"--tooltip-file={bitmap}", "--disable-gpu"],
                cwd=root,
                env={**os.environ, "BROKEN_OATH_SAVED": str(saved), "OATH_MARKET_LEAGUE": "offline"},
                stdout=log, stderr=subprocess.STDOUT,
            )
            try:
                port = cdp_port(profile, proc)
                with sync_playwright() as pw:
                    browser = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}", timeout=10000)
                    check(browser, evidence)
                print("PASS: unknown replay shows one-click CTA, requests retry, and does not send")
            finally:
                if proc.poll() is None:
                    subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], check=False)
                proc.wait(timeout=10)


if __name__ == "__main__":
    main(*(Path(x).resolve() for x in sys.argv[1:]))
