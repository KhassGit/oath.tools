"""Exercise the production report entry point without writing to GitHub."""

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TITLE = "Broken Oath data revision: build 103, 20261205T123620Z"
SIGNAL = {
    "title": TITLE,
    "body": "Official build signal",
    "price_check_builds": [102, 103],
}
MARKER = "<!-- price-check-archive-audit:v1:b102-b103 -->"

FAKE_GH = r"""#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
p = Path(os.environ["MOCK_GH"])
data = json.loads(p.read_text())
args = sys.argv[1:]
def save():
    p.write_text(json.dumps(data))
if args[:2] == ["issue", "list"]:
    print(json.dumps(data["issues"]))
elif args[:3] == ["api", "--method", "POST"]:
    fields = dict(x.split("=", 1) for i,x in enumerate(args) if i and args[i-1] == "-f")
    if args[3] == "repos/test/repo/issues":
        n = len(data["issues"]) + 1
        data["issues"].append({"number": n, "title": fields["title"], "body": fields["body"]})
        save()
        print(n)
    elif args[3] == "repos/test/repo/issues/1/comments":
        data["comments"].append({"user": {"login": "github-actions[bot]"}, "body": fields["body"]})
        save()
    else:
        sys.exit(2)
elif args == ["api", "--paginate", "repos/test/repo/issues/1/comments?per_page=100"]:
    if os.environ.get("MOCK_BAD_COMMENTS"):
        print("{}")
    else:
        print("[]")
        print(json.dumps(data["comments"]))
else:
    sys.exit(2)
"""

FAKE_CURL = r"""#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
if Path(os.environ["MOCK_ARCHIVE_FAIL"]).exists():
    sys.exit(22)
table = sys.argv[-1].split("/")[-1].split(".")[0]
group = {"item_bases": "bases", "uniques": "uniques", "affixes": "affixes", "stat_text": "texts"}[table]
key = "Key" if table == "stat_text" else "Id"
print(json.dumps({group: [{key: "x", "Name": "fixture"}]}))
"""


class GameDataSignalReport(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.temp = Path(tmp.name)
        self.state = self.temp / "gh.json"
        self.fail = self.temp / "fail"
        self.signals = self.temp / "signals.json"
        self.signals.write_text(json.dumps([SIGNAL]))
        self.write_state([], [])
        for name, program in (("gh", FAKE_GH), ("curl", FAKE_CURL)):
            path = self.temp / name
            path.write_text(program)
            path.chmod(0o755)
        self.env = dict(
            os.environ,
            PATH=f"{self.temp}:{os.environ['PATH']}",
            GH_REPO="test/repo",
            MOCK_GH=str(self.state),
            MOCK_ARCHIVE_FAIL=str(self.fail),
        )

    def write_state(self, issues, comments):
        self.state.write_text(json.dumps({"issues": issues, "comments": comments}))

    def read_state(self):
        return json.loads(self.state.read_text())

    def report(self):
        return subprocess.run(
            ["bash", "scripts/report_game_data_signals.sh", str(self.signals)],
            cwd=ROOT,
            env=self.env,
            check=True,
            text=True,
            capture_output=True,
        ).stdout

    def test_archive_failure_does_not_prevent_later_attachment_or_duplicate_issue(self):
        self.fail.touch()
        self.assertIn("retry the audit", self.report())
        self.assertEqual(len(self.read_state()["issues"]), 1)
        self.assertEqual(self.read_state()["comments"], [])
        self.fail.unlink()
        self.assertIn("Attached exact archive audit", self.report())
        self.assertIn("already attached", self.report())
        data = self.read_state()
        self.assertEqual(len(data["issues"]), 1)
        self.assertEqual(len(data["comments"]), 1)
        body = data["comments"][0]["body"]
        self.assertTrue(body.startswith(MARKER + "\n"))
        self.assertIn("| item_bases | 0 | 0 | 0 | 0 | 0 |", body)

    def test_old_issue_is_enriched_and_other_author_cannot_mark_confirmation(self):
        self.write_state(
            [{"number": 1, "title": TITLE, "body": "Existing without audit"}],
            [{"user": {"login": "not-the-app"}, "body": MARKER + "\npretend"}],
        )
        self.assertIn("Attached exact archive audit", self.report())
        self.assertIn("already attached", self.report())
        self.assertEqual(len(self.read_state()["issues"]), 1)
        self.assertEqual(len(self.read_state()["comments"]), 2)

    def test_valid_empty_feed_writes_nothing(self):
        self.signals.write_text("[]")
        self.report()
        self.assertEqual(self.read_state(), {"issues": [], "comments": []})

    def test_same_build_signal_is_only_recorded_as_an_issue(self):
        self.signals.write_text(
            json.dumps([{**SIGNAL, "price_check_builds": [103, 103]}])
        )
        self.report()
        self.assertEqual(len(self.read_state()["issues"]), 1)
        self.assertEqual(self.read_state()["comments"], [])

    def test_invalid_comment_listing_fails_closed(self):
        self.env["MOCK_BAD_COMMENTS"] = "yes"
        with self.assertRaises(subprocess.CalledProcessError):
            self.report()
        self.assertEqual(len(self.read_state()["issues"]), 1)
        self.assertEqual(self.read_state()["comments"], [])
