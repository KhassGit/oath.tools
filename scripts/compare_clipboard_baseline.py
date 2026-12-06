import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def run(root, label, evidence, prefix):
    env = {**os.environ, "LOCALAPPDATA": str(prefix / label)}
    checked = subprocess.run(
        [sys.executable, "-c",
         "import sys; sys.path.insert(0,'scanner'); import catalog; "
         "assert catalog.item_dir() is None; print('no installed catalog')"],
        cwd=root, env=env, capture_output=True, encoding="utf-8", check=True,
        timeout=30,
    )
    result = subprocess.run(
        [sys.executable, "scripts/check_clipboard_items.py"],
        cwd=root, env=env, capture_output=True, encoding="utf-8", check=False,
        timeout=60,
    )
    text = checked.stdout + result.stdout + result.stderr
    (evidence / f"{label}.log").write_text(text, encoding="utf-8")
    tests = re.search(r"^Ran (\d+) tests? in", text, re.M)
    failures = set(re.findall(r"^(?:FAIL|ERROR): (.+)$", text, re.M))
    if not tests or (result.returncode and not failures):
        raise RuntimeError(f"{label} suite did not complete as expected")
    print(f"{label}: {tests[1]} tests, {len(failures)} distinct failed cases without installed game data")
    return int(tests[1]), failures


def main():
    baseline = Path(sys.argv[1]).resolve()
    evidence = Path(sys.argv[2]).resolve()
    evidence.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="oath-clipboard-baseline-") as directory:
        prefix = Path(directory)
        old_count, old = run(baseline, "published-1.4.262", evidence, prefix)
        new_count, new = run(Path.cwd(), "candidate-1.4.263", evidence, prefix)
    if old_count != new_count or new - old:
        raise RuntimeError(f"Different coverage or candidate-only failure: {sorted(new - old)}")
    if old - new:
        print(f"Candidate resolved {len(old - new)} prior fixture failures")
    print("No candidate-only clipboard suite failures. This comparison does not certify the no-install modifier path.")


if __name__ == "__main__":
    main()
