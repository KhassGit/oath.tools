"""Integration tests for the GNU timeout wrapper used by Actions."""

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TIMEOUT = shutil.which("timeout")


@unittest.skipUnless(
    sys.platform.startswith("linux") and TIMEOUT and shutil.which("bash"),
    "Requires GNU timeout and Bash",
)
class BoundedLadderTests(unittest.TestCase):
    def exercise(self, primary, simulation, budget=2):
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work)
            scripts = folder / "scripts"
            scripts.mkdir()
            for name in ("ladder_collect.py", "ladder_collect_bounded.sh"):
                shutil.copyfile(ROOT / "scripts" / name, scripts / name)
            (scripts / "ladder_index.py").write_text(primary, encoding="utf-8")
            (scripts / "ladder_sim.py").write_text(simulation, encoding="utf-8")
            stage = folder / "stage"
            stage.mkdir()
            ladder = stage / "ladder.json"
            ladder.write_text('{"time":"old","sim_dps":123}', encoding="utf-8")
            # A staged previous value or leftover marker must never be treated as fresh.
            (stage / "ladder-primary.json").write_text(
                '{"time":"stale-checkpoint"}', encoding="utf-8"
            )
            (stage / "ladder-sim-checkpoint.json").write_text(
                '{"time":"stale-sim"}', encoding="utf-8"
            )
            result = subprocess.run(
                [
                    "bash",
                    "scripts/ladder_collect_bounded.sh",
                    str(stage),
                    "sc",
                    str(budget),
                ],
                cwd=folder,
                capture_output=True,
                text=True,
                timeout=12,
                check=False,
            )
            return result, json.loads(ladder.read_text(encoding="utf-8"))

    primary = """
from pathlib import Path
def index(folder, league, **kwargs):
    (Path(folder) / "ladder.json").write_text('{"time":"new","league":"sc"}')
"""

    def test_completed_primary_survives_aborted_optional_simulation(self):
        sim = """
import time
from pathlib import Path
def simulate(folder, **kwargs):
    (Path(folder) / "ladder.json").write_text('{"incomplete":')
    time.sleep(20)
"""
        result, ladder = self.exercise(self.primary, sim)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(ladder, {"time": "new", "league": "sc"})
        self.assertIn("Optional simulation exceeded", result.stdout)

    def test_completed_batches_survive_next_batch_timeout(self):
        sim = """
import time
from pathlib import Path
def simulate(folder, partial_path, **kwargs):
    temp = partial_path.with_suffix(".tmp")
    temp.write_text('{"time":"new","sim_dps":456,"sim_partial":true}')
    temp.replace(partial_path)
    (Path(folder) / "ladder.json").write_text('{"incomplete":')
    time.sleep(20)
"""
        result, ladder = self.exercise(self.primary, sim)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(ladder, {"time": "new", "sim_dps": 456, "sim_partial": True})
        self.assertIn("publishing completed simulation batches only", result.stdout)

    def test_primary_timeout_does_not_publish_stale_data(self):
        primary = """
import time
def index(folder, league, **kwargs):
    time.sleep(20)
"""
        result, ladder = self.exercise(primary, "def simulate(*args, **kwargs): pass")
        # Import still succeeds; only primary sleeps.
        self.assertEqual(result.returncode, 124, result.stderr)
        self.assertEqual(ladder["time"], "old")
        self.assertNotIn("publishing", result.stdout)

    def test_success_preserves_new_simulation(self):
        sim = """
from pathlib import Path
def simulate(folder, **kwargs):
    (Path(folder) / "ladder.json").write_text('{"time":"new","sim_dps":456}')
"""
        result, ladder = self.exercise(self.primary, sim)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(ladder, {"time": "new", "sim_dps": 456})

    def test_primary_failure_keeps_failing(self):
        primary = """
def index(folder, league, **kwargs):
    raise ValueError("invalid core")
"""
        result, ladder = self.exercise(primary, "def simulate(*args, **kwargs): pass")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("invalid core", result.stderr)
        self.assertEqual(ladder["time"], "old")


if __name__ == "__main__":
    unittest.main()
