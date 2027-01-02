#!/usr/bin/env python3
"""The leaderboard from finished runs: one row per run, every day shown (requests done / NPC satisfaction), no averages.

    python evals/leaderboard.py [runs_dir ...] [--csv out.csv] [--pack score.json]

runs_dir: one or more folders that hold run folders (default: runs/ of this workspace). Put everybody's runs/ side by
side and name them all. A run is read from what Harbor and the verifier wrote: config.json (harness, model), the task
package's name (version, venue, days, mode) and steps/d<k>/verifier/reward.json (the day's score). Days that have no
score yet show as "..". A failed fetch of the day's verifier result shows as "ERR".
A day on which some colour camera images were drawn by MuJoCo instead of the drawn venue (the render sidecar was
down: `camera_fallbacks` in reward.json, or `render_fallback` events in the day's world log) is
flagged "fb<N>" in its cell: its score was not obtained under the exam's normal conditions.
--pack writes everything a leaderboard entry needs into one file, score.json: for every run its package, harness and
model, its job id (the id under which `harbor upload` puts the run on Harbor Hub), and for every day the verifier's
result, how long the agent worked and what the harness reported as its cost.
Nothing else of a run goes into it (no logs, no conversations, no keys, no paths of your machine).
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

VENUES = ["home", "office", "library", "hospital", "restaurant", "supermarket"]
TASK = re.compile(r"^(rde[a-z0-9]*)-([a-z]+)-(\d+)d(w?)-([a-z]+)$")


def read_run(run: Path) -> dict | None:
    try:
        cfg = json.loads((run / "config.json").read_text())
        agent = (cfg.get("agents") or [])[0]
        m = TASK.match(Path(cfg["tasks"][0]["path"]).name)
    except (OSError, ValueError, KeyError, IndexError):
        return None
    if not m:
        return None
    days = {}
    for f in run.glob("*/steps/d*/verifier/reward.json"):
        try:
            k = int(f.parts[-3][1:])
            days[k] = json.loads(f.read_text())
        except (OSError, ValueError):
            continue
        # The verifier writes {"reward": 0, "error": 1} if it cannot fetch the day's result.
        # Only export that numeric flag, never free-form diagnostics.
        if days[k].pop("error", None) == 1:
            days[k]["error"] = 1
        if "camera_fallbacks" not in days[k]:              # (not in the result: count the world log's events)
            ev = f.parents[1] / "artifacts" / "world" / f"d{k}" / "env" / "events.jsonl"
            try:
                days[k]["camera_fallbacks"] = sum('"render_fallback"' in l for l in open(ev, errors="ignore"))
            except OSError:
                pass
    for f in run.glob("*/result.json"):                    # Harbor's own record of each day: its duration and cost
        try:
            steps = json.loads(f.read_text()).get("step_results") or []
        except (OSError, ValueError):
            continue
        for s in steps:
            try:
                k = int(str(s.get("step_name"))[1:])
            except ValueError:
                continue
            if k not in days:
                continue
            ex, ag = s.get("agent_execution") or {}, s.get("agent_result") or {}
            try:
                t0, t1 = (datetime.fromisoformat(ex[x].replace("Z", "+00:00")) for x in ("started_at", "finished_at"))
                days[k]["minutes"] = round((t1 - t0).total_seconds() / 60, 1)
            except (KeyError, TypeError, ValueError, AttributeError):
                pass
            if isinstance(ag.get("cost_usd"), (int, float)):
                days[k]["cost_usd"] = round(ag["cost_usd"], 4)
    try:
        job_id = json.loads((run / "result.json").read_text()).get("id")       # Harbor Hub lists the run under this id
    except (OSError, ValueError):
        job_id = None
    return {"run": run.name, "job_id": job_id, "package": m[0], "venue": m[2], "n_days": int(m[3]),
            "mode": m[5], "harness": agent.get("name") or "?", "model": (agent.get("model_name") or "-").split("/")[-1],
            "days": days}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("dirs", nargs="*", default=[str(Path(__file__).resolve().parents[1] / "runs")])
    ap.add_argument("--csv")
    ap.add_argument("--pack", metavar="score.json", help="write one file with every run's daily results, for a leaderboard entry")
    a = ap.parse_args()
    runs = [r for d in a.dirs for p in sorted(Path(d).iterdir()) if p.is_dir() and (r := read_run(p))]
    if not runs:
        sys.exit("no runs with a config.json of a Robot Daily Exam task under " + ", ".join(a.dirs))
    runs.sort(key=lambda r: (r["mode"], r["model"], r["harness"],
                             VENUES.index(r["venue"]) if r["venue"] in VENUES else 9, r["run"]))
    if a.pack:
        keep = ("reward", "done_rule", "requests", "npc_completion", "npc_satisfaction", "drops", "breaks",
                "camera_fallbacks", "minutes", "cost_usd", "error")
        out = {"format": "rde-score/1", "created": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "runs": [{**{x: r[x] for x in ("run", "job_id", "package", "venue", "mode", "n_days", "harness", "model")},
                         "days": [{"day": k, **{x: d[x] for x in keep if d.get(x) is not None}}
                                  for k, d in sorted(r["days"].items())]} for r in runs]}
        Path(a.pack).write_text(json.dumps(out, indent=1) + "\n")
        short = [r["run"] for r in runs if len(r["days"]) < r["n_days"]]
        print(f"{a.pack}: {len(runs)} run(s)" + (f"; not finished yet: {', '.join(short)}" if short else ""), file=sys.stderr)
        print("The runs are looked up on Harbor Hub by their job ids: upload each one with `harbor upload runs/<job name> --public`.",
              file=sys.stderr)
    n = max(r["n_days"] for r in runs)
    head = ["mode", "model", "harness", "venue", "run"] + [f"d{k}" for k in range(1, n + 1)]
    rows = []
    for r in runs:
        cells = []
        for k in range(1, n + 1):
            d = r["days"].get(k)
            fb = (d or {}).get("camera_fallbacks") or 0
            if k > r["n_days"] or d is None:
                cells.append("" if k > r["n_days"] else "..")
                continue
            score = "ERR" if d.get("error") else (
                f'{d.get("done_rule", "?")}/{d.get("requests", "?")} ({d.get("npc_satisfaction", 0):.2f})')
            cells.append(score + (f" fb{int(fb)}" if fb else ""))
        rows.append([r["mode"], r["model"], r["harness"], r["venue"], r["run"]] + cells)
    print("Each cell: requests done / requests (the people's satisfaction, 0 to 1). `..`: the day has no score yet. "
          "`ERR`: the verifier could not fetch the day's result. "
          "`fb<N>`: N colour images of that day were drawn by MuJoCo (the render container was down), so the day "
          "was not run under normal conditions.\n")
    print("| " + " | ".join(head) + " |")
    print("|" + "---|" * len(head))
    for row in rows:
        print("| " + " | ".join(row) + " |")
    if a.csv:
        with open(a.csv, "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["mode", "model", "harness", "venue", "run", "day", "done_rule", "requests", "reward",
                        "npc_completion", "npc_satisfaction", "drops", "breaks", "camera_fallbacks", "error"])
            for r in runs:
                for k, d in sorted(r["days"].items()):
                    w.writerow([r["mode"], r["model"], r["harness"], r["venue"], r["run"], k] +
                               [d.get(x, "") for x in ("done_rule", "requests", "reward", "npc_completion",
                                                       "npc_satisfaction", "drops", "breaks", "camera_fallbacks", "error")])


if __name__ == "__main__":
    main()
