import json
import pathlib
import subprocess
import tempfile
import unittest

from scripts import ladder_history as lh


def snapshot(timestamp, heroes=True):
    return {"time": timestamp, "heroes": [{"hero": "test"}] if heroes else []}


class LadderHistoryTests(unittest.TestCase):
    def setUp(self):
        self.league = "am2-sc-trade"
        self.empty = {"schema": 1, "league": self.league, "snapshots": []}

    def test_selects_latest_real_capture_per_day_and_preserves_old_days(self):
        old = lh.history(
            self.league,
            self.empty,
            [
                ("a" * 40, snapshot("2026-12-04T01:00:00Z")),
                ("b" * 40, snapshot("2026-12-04T02:00:00Z")),
            ],
        )
        result = lh.history(
            self.league,
            old,
            [
                ("c" * 40, snapshot("2026-12-05T02:00:00Z")),
                ("d" * 40, snapshot("2026-12-04T01:00:00Z")),
                ("e" * 40, snapshot("2026-12-06T01:00:00Z", heroes=False)),
            ],
        )
        self.assertEqual(
            [x["revision"] for x in result["snapshots"]], ["c" * 40, "b" * 40]
        )
        self.assertEqual(lh.history(self.league, result, []), result)

    def test_rejects_mismatched_league_or_unqualified_time(self):
        with self.assertRaises(ValueError):
            lh.history("am2-hc-trade", self.empty, [])
        with self.assertRaises(ValueError):
            lh.history(
                self.league,
                self.empty,
                [("a" * 40, snapshot("2026-12-05T02:00:00"))],
            )

    def test_published_head_catalogs_new_capture_without_second_job(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = pathlib.Path(temporary)
            work = root / "work"
            remote = root / "remote.git"

            def git(repo, *args):
                return subprocess.check_output(
                    ["git", "-C", str(repo), *args], text=True
                ).strip()

            git(root, "init", "--bare", str(remote))
            git(root, "init", "-b", "market-history", str(work))
            git(work, "config", "user.name", "Ladder test")
            git(work, "config", "user.email", "test@example.invalid")
            git(work, "remote", "add", "origin", str(remote))
            paths = [
                pathlib.Path("ladders", self.league),
                pathlib.Path("ladders", "am2-hc-trade"),
            ]
            for path in paths:
                (work / path).mkdir(parents=True)
                (work / path / "ladder.json").write_text(
                    json.dumps(snapshot("2026-12-07T00:38:00Z")), encoding="utf-8"
                )
            git(work, "add", ".")
            git(work, "commit", "-m", "Earlier capture")
            lh.commit_captures_and_history(work)
            git(work, "push", "origin", "HEAD:market-history")
            old = git(remote, "rev-parse", "market-history")

            for path in paths:
                (work / path / "ladder.json").write_text(
                    json.dumps(snapshot("2026-12-07T08:58:00Z")), encoding="utf-8"
                )
            git(work, "add", "ladders")
            lh.commit_captures_and_history(work)
            # Remote is unchanged until the single push of both new commits.
            self.assertEqual(git(remote, "rev-parse", "market-history"), old)
            git(work, "push", "origin", "HEAD:market-history")
            self.assertEqual(
                git(remote, "rev-list", "--count", old + "..market-history"), "2"
            )
            capture = git(remote, "rev-parse", "market-history^")
            for path in paths:
                catalog_path = (path / "ladder-history-v1.json").as_posix()
                catalog = json.loads(
                    git(remote, "show", "market-history:" + catalog_path)
                )
                self.assertEqual(
                    catalog["snapshots"],
                    [
                        {
                            "day": "2026-12-07",
                            "time": "2026-12-07T08:58:00Z",
                            "revision": capture,
                        }
                    ],
                )
                immutable = (path / "ladder.json").as_posix()
                self.assertEqual(
                    json.loads(git(remote, "show", capture + ":" + immutable))["time"],
                    "2026-12-07T08:58:00Z",
                )
            lh.commit_captures_and_history(work)
            self.assertEqual(
                git(work, "rev-parse", "HEAD"),
                git(remote, "rev-parse", "market-history"),
            )
