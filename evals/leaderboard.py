#!/usr/bin/env python3
"""The leaderboard from finished runs: one row per run, every day shown (requests done / NPC satisfaction), no averages.

    python evals/leaderboard.py [runs_dir ...] [--csv out.csv] [--gt]

runs_dir: one or more folders that hold run folders (default: runs/ of this workspace). Put everybody's runs/ side by
side and name them all. A run is read from what Harbor and the verifier wrote: config.json (harness, model), the task
package's name (version, venue, days, mode) and steps/d<k>/verifier/reward.json (the day's score). Days that have no
score yet show as "..". --gt also lists the ground-truth robot's runs.
A day on which some colour camera images were drawn by MuJoCo instead of the drawn venue (the render sidecar was
down: `camera_fallbacks` in reward.json, or `render_fallback` events in the day's world log for older runs) is
flagged "fb<N>" in its cell: its score was not obtained under the exam's normal conditions.
The `images` column says which images file a run was made on (v1.1 or v2, read from what the world wrote into the
day's result). Scores from the two are not comparable: v2 fixed several ways of getting points that v1.1 gave away.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from pathlib import Path

VENUES = ["home", "office", "library", "hospital", "restaurant", "supermarket"]
TASK = re.compile(r"^(rde[a-z0-9]*)-([a-z]+)-(\d+)d(w?)-([a-z]+)$")


def read_run(run: Path) -> dict | None:
    try:
        cfg = json.loads((run / "config.json").read_text())
        agent = (cfg.get("agents") or [{"name": "oracle"}])[0]     # Harbor leaves its default agent out
        m = TASK.match(Path(cfg["tasks"][0]["path"]).name)
    except (OSError, ValueError, KeyError, IndexError):
        return None
    if not m:
        return None
    days, v2 = {}, False
    for f in run.glob("*/steps/d*/verifier/reward.json"):
        try:
            k = int(f.parts[-3][1:])
            days[k] = json.loads(f.read_text())
        except (OSError, ValueError):
            continue
        v2 = v2 or "camera_fallbacks" in days[k]           # (the v2 world writes the count; v1.1 did not)
        if "camera_fallbacks" not in days[k]:              # (runs before the count was in the result)
            ev = f.parents[1] / "artifacts" / "world" / f"d{k}" / "env" / "events.jsonl"
            try:
                days[k]["camera_fallbacks"] = sum('"render_fallback"' in l for l in open(ev, errors="ignore"))
            except OSError:
                pass
    return {"run": run.name, "version": {"rde": "v2"}.get(m[1], m[1][3:]), "images": "v2" if v2 else "v1.1" if days else "?",
            "venue": m[2], "n_days": int(m[3]),
            "mode": m[5], "harness": agent.get("name") or "?", "model": (agent.get("model_name") or "-").split("/")[-1],
            "days": days}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("dirs", nargs="*", default=[str(Path(__file__).resolve().parents[1] / "runs")])
    ap.add_argument("--csv")
    ap.add_argument("--gt", action="store_true")
    a = ap.parse_args()
    runs = [r for d in a.dirs for p in sorted(Path(d).iterdir()) if p.is_dir() and (r := read_run(p))]
    runs = [r for r in runs if a.gt or r["harness"] != "oracle"]
    if not runs:
        sys.exit("no runs with a config.json of a Robot Daily Exam task under " + ", ".join(a.dirs))
    runs.sort(key=lambda r: (r["version"], r["images"], r["mode"], r["model"], r["harness"],
                             VENUES.index(r["venue"]) if r["venue"] in VENUES else 9, r["run"]))
    n = max(r["n_days"] for r in runs)
    head = ["version", "images", "mode", "model", "harness", "venue", "run"] + [f"d{k}" for k in range(1, n + 1)]
    rows = []
    for r in runs:
        cells = []
        for k in range(1, n + 1):
            d = r["days"].get(k)
            fb = (d or {}).get("camera_fallbacks") or 0
            cells.append("" if k > r["n_days"] else ".." if d is None else
                         f'{d.get("done_rule", "?")}/{d.get("requests", "?")} ({d.get("npc_satisfaction", 0):.2f})' +
                         (f" fb{int(fb)}" if fb else ""))
        rows.append([r["version"], r["images"], r["mode"], r["model"], r["harness"], r["venue"], r["run"]] + cells)
    print("每格：做成的件数/总件数（NPC 满意度 0~1）；`..` 是这一天还没有分数；`fb<N>`：这一天有 N 张彩色图是 MuJoCo 画的"
          "（渲染容器挂了），不是正常条件下的成绩。"
          "`images` 一列是这场考试用的镜像版本，v1.1 和 v2 的分数不能放在一起比。\n")
    print("| " + " | ".join(head) + " |")
    print("|" + "---|" * len(head))
    for row in rows:
        print("| " + " | ".join(row) + " |")
    if a.csv:
        with open(a.csv, "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["version", "images", "mode", "model", "harness", "venue", "run", "day", "done_rule", "requests", "reward",
                        "npc_completion", "npc_satisfaction", "drops", "breaks", "camera_fallbacks"])
            for r in runs:
                for k, d in sorted(r["days"].items()):
                    w.writerow([r["version"], r["images"], r["mode"], r["model"], r["harness"], r["venue"], r["run"], k] +
                               [d.get(x, "") for x in ("done_rule", "requests", "reward", "npc_completion",
                                                       "npc_satisfaction", "drops", "breaks", "camera_fallbacks")])


if __name__ == "__main__":
    main()
