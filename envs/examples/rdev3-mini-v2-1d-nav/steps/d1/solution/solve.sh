#!/bin/bash
# The ground-truth robot does day 1 inside the world container (world started with WORLD_GT=1: run_trial.sh gt).
# This step only waits for it; the day is then ended and judged like any examinee's.
python3 - <<'PY'
import json, sys, time, urllib.request
while True:
    s = json.load(urllib.request.urlopen("http://world:8801/v1/gt/1", timeout=30))["state"]
    if s == "done":
        break
    if s != "running":
        sys.exit("ground truth: " + s)
    time.sleep(10)
PY
