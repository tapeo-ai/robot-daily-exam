import csv
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class LeaderboardTest(unittest.TestCase):
    def test_verifier_failure_is_not_a_measured_zero(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            run = root / "home"
            run.mkdir()
            config = {"agents": [{"name": "test"}], "tasks": [{"path": "rdev3-home-10d-nav"}]}
            (run / "config.json").write_text(json.dumps(config))
            for day, reward in [(1, {"reward": 0, "error": 1}),
                                (2, {"reward": 0, "requests": 10, "done_rule": 0, "error": "private"})]:
                folder = run / "trial" / "steps" / f"d{day}" / "verifier"
                folder.mkdir(parents=True)
                (folder / "reward.json").write_text(json.dumps(reward))

            pack, table = root / "score.json", root / "scores.csv"
            result = subprocess.run([sys.executable, Path(__file__).with_name("leaderboard.py"), root,
                                     "--pack", pack, "--csv", table], check=True, capture_output=True, text=True)
            self.assertIn("| ERR | 0/10 (0.00) | .. |", result.stdout)
            first, second = json.loads(pack.read_text())["runs"][0]["days"]
            self.assertEqual(first, {"day": 1, "reward": 0, "error": 1})
            self.assertNotIn("error", second)
            with table.open(newline="") as f:
                self.assertEqual([r["error"] for r in csv.DictReader(f)], ["1", ""])
