"""Run contributor checks without writing build products into the checkout."""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "desktop"
PYTHON = sys.executable
NPM = shutil.which("npm.cmd" if os.name == "nt" else "npm")
if not NPM:
    sys.exit("Install Node.js and npm before running check.")

with tempfile.TemporaryDirectory(prefix="oath-check-") as directory:
    env = dict(os.environ, PYTHONPYCACHEPREFIX=str(Path(directory) / "pycache"))
    sources = ["scanner", "scripts", "tests"]
    checks = [
        (DESKTOP, [NPM, "run", "format:check"]),
        (DESKTOP, [NPM, "run", "lint"]),
        (DESKTOP, [NPM, "test"]),
        (
            ROOT,
            [
                shutil.which("node") or "node",
                "--test",
                "ops/private-report-reader/worker.test.mjs",
            ],
        ),
        (
            DESKTOP,
            [NPM, "run", "build", "--", "--outDir", str(Path(directory) / "dist")],
        ),
        (ROOT, [PYTHON, "-m", "ruff", "format", "--no-cache", "--check", *sources]),
        (ROOT, [PYTHON, "-m", "ruff", "check", "--no-cache", *sources]),
        (ROOT, [PYTHON, "-m", "compileall", "-q", *sources]),
        (ROOT, [PYTHON, "scripts/check_game_exports.py"]),
        (ROOT, [PYTHON, "tests/test_capture_requests.py"]),
        (ROOT, [PYTHON, "tests/test_game_market_form.py"]),
        (ROOT, [PYTHON, "tests/test_market_history.py"]),
        (ROOT, [PYTHON, "tests/test_market_wayback.py"]),
        (
            ROOT,
            [
                PYTHON,
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
                "-p",
                "test_ladder_history.py",
            ],
        ),
        (
            ROOT,
            [
                PYTHON,
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
                "-p",
                "test_ladder_leagues.py",
            ],
        ),
        (
            ROOT,
            [
                PYTHON,
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
                "-p",
                "test_ladder_profile_archive.py",
            ],
        ),
        (ROOT, [PYTHON, "tests/test_riven_growth.py"]),
        (ROOT, [PYTHON, "tests/test_grown_riven_ocr.py"]),
        (ROOT, [PYTHON, "tests/test_windows_release.py"]),
        (ROOT, [PYTHON, "tests/test_publish_windows_release.py"]),
        (ROOT, [PYTHON, "tests/test_local_game_art.py"]),
        (ROOT, [PYTHON, "tests/test_base_grade.py"]),
        (ROOT, [PYTHON, "tests/test_item_identity.py"]),
        (ROOT, [PYTHON, "tests/test_report_identity.py"]),
        (ROOT, [PYTHON, "tests/test_report_ocr.py"]),
        (ROOT, [PYTHON, "tests/test_market_transport.py"]),
        (ROOT, [PYTHON, "tests/test_recent_market_lots.py"]),
        (
            ROOT,
            [
                PYTHON,
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
                "-p",
                "test_game_patch.py",
            ],
        ),
        (
            ROOT,
            [
                PYTHON,
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
                "-p",
                "test_hud_loot_quotes.py",
            ],
        ),
    ]
    checks.append(
        (
            ROOT,
            [
                PYTHON,
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
                "-p",
                "test_ladder_sim.py",
            ],
        )
    )
    if os.name == "nt":
        checks.append((ROOT, [PYTHON, "tests/test_market_snapshot.py"]))
        sys.pycache_prefix = env["PYTHONPYCACHEPREFIX"]
        sys.path.insert(0, str(ROOT / "scanner"))
        from catalog import item_dir

        if item_dir():
            checks.append((ROOT, [PYTHON, "tests/test_ocr_word_boundaries.py"]))
        else:
            print("Installed-game OCR tests skipped: Broken Oath catalog unavailable.")
    failed = []
    for cwd, command in checks:
        print("+", *command, flush=True)
        if subprocess.run(command, cwd=cwd, env=env, check=False).returncode:
            failed.append(" ".join(command))
    if failed:
        sys.exit("Failed checks:\n" + "\n".join(failed))
