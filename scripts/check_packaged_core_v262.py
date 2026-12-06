"""One-off GUI smoke of the exact 1.4.262 candidate, without a personal profile."""
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from zipfile import ZipFile

from check_windows_release import verify_release
from playwright.sync_api import expect, sync_playwright

EXPECTED = "ebecbe33dfa749bb2a9d7154f6be49615c4ecc5854c5643bd41a0cc42dc0b179"
REGIONAL = (
    "Ninefold Quiver",
    "The Sundered Vow",
    "Link of the Sundered Chain",
    "Dwarven Rune of the Falling Sky",
)
HEART = "Heart of Entropy"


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
    raise RuntimeError(f"No renderer appeared for the disposable process (exit={proc.poll()})")


def exact_app_view(browser, selector):
    for _ in range(60):
        for context in browser.contexts:
            for page in context.pages:
                if page.locator(selector).count():
                    return page
        time.sleep(0.25)
    raise AssertionError(f"App view not found: {selector}")


def check(browser, evidence):
    overlay = exact_app_view(browser, "main")
    overlay.evaluate("() => window.oath.control('guides')")
    wiki = exact_app_view(browser, "main.economy .library-search")
    search = wiki.locator(".library-search input")
    search.fill("The Core")
    wiki.locator(".guide-card").filter(has=wiki.get_by_text("The Core", exact=True)).first.click()
    core = wiki.locator(".core-rewards")
    expect(core).to_be_visible(timeout=12000)
    expect(wiki.locator("html")).to_have_attribute("lang", "en")
    mode = core.locator("select:has(option[value='standard'])")
    expect(mode).to_have_count(1)
    expect(mode).to_have_value("standard")
    expect(core.get_by_role("row").filter(has_text="Deep-Forged Band")).to_have_count(1)
    for name in (HEART, *REGIONAL):
        expect(core.get_by_text(name, exact=True)).to_have_count(0)
    expect(core).to_contain_text("14.7%")
    mode.select_option("sigil_unmade")
    expect(core.get_by_role("row").filter(has_text=HEART)).to_contain_text(re.compile(r"15\s*%"))
    for name in REGIONAL:
        expect(core.get_by_text(name, exact=True)).to_have_count(0)
    mode.scroll_into_view_if_needed()
    wiki.screenshot(path=str(evidence / "core-rewards-sigil-unmade-en.png"))
    mode.select_option("sundered_sky")
    expect(core.get_by_text(HEART, exact=True)).to_have_count(0)
    for name in REGIONAL:
        expect(core.get_by_text(name, exact=True)).to_have_count(1)
    mode.select_option("standard")
    expect(core.get_by_text(REGIONAL[0], exact=True)).to_have_count(0)
    wiki.get_by_role("button", name="Results list", exact=True).click()
    search.fill(HEART)
    wiki.locator(".guide-card").filter(has=wiki.get_by_text(HEART, exact=True)).first.click()
    term = wiki.locator("dt").filter(has_text=re.compile(r"^Core reward per kill$"))
    expect(term).to_be_visible()
    example = term.locator("xpath=following-sibling::dd[1]")
    expect(example).to_be_visible()
    expect(example).to_contain_text(re.compile(r"Sigil Unmade · 15\s*%"))
    value = example.inner_text()
    assert "Standard Core" not in value and "Sundered Sky" not in value, value
    term.scroll_into_view_if_needed()
    wiki.screenshot(path=str(evidence / "heart-of-entropy-en.png"))
    wiki.get_by_role("button", name="Results list", exact=True).click()
    expect(wiki.locator(".guide-card").filter(has=wiki.get_by_text(HEART, exact=True)).first).to_be_visible()


def main(assets, evidence):
    evidence.mkdir(parents=True, exist_ok=True)
    verify_release(assets, "1.4.262")
    archive = assets / "oath.tools-Windows-x64.zip"
    with archive.open("rb") as stream:
        assert hashlib.file_digest(stream, "sha256").hexdigest() == EXPECTED
    with tempfile.TemporaryDirectory(prefix="oath262-core-") as directory:
        root = Path(directory)
        with ZipFile(archive) as release:
            release.extractall(root / "build")
        exe = root / "build" / "oath.tools" / "oath.tools.exe"
        profile, saved = root / "profile", root / "Saved"
        for folder in (profile, saved / "SaveGames", saved / "Logs"):
            folder.mkdir(parents=True, exist_ok=True)
        (profile / "language.txt").write_text("en", encoding="utf-8")
        with (evidence / "boot.log").open("wb") as log:
            proc = subprocess.Popen(
                [str(exe), "--test-windows", f"--user-data-dir={profile}",
                 "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0",
                 "--disable-gpu", "--lang=en-US"],
                cwd=root, env={**os.environ, "BROKEN_OATH_SAVED": str(saved)},
                stdout=log, stderr=subprocess.STDOUT,
            )
            try:
                port = cdp_port(profile, proc)
                with sync_playwright() as pw:
                    browser = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}", timeout=10000)
                    try:
                        check(browser, evidence)
                    except Exception:
                        for i, context in enumerate(browser.contexts):
                            for j, page in enumerate(context.pages):
                                try:
                                    page.screenshot(path=str(evidence / f"diagnostic-{i}-{j}.png"))
                                except Exception as capture_error:
                                    print(f"Could not capture diagnostic: {capture_error}")
                        raise
                print("PASS: verified portable package, Core modes, item example and return path")
            finally:
                if proc.poll() is None:
                    subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], check=False)
                proc.wait(timeout=10)


if __name__ == "__main__":
    main(*(Path(x).resolve() for x in sys.argv[1:]))
