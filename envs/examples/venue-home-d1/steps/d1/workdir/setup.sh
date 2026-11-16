#!/bin/bash
# Day 1: what the robot finds in its working directory this morning.
set -e
cd "$(dirname "$0")"
FRESH=0
if [ "$FRESH" = 1 ] && [ 1 -gt 1 ]; then          # no-memory condition: yesterday's notes are gone
  find . -mindepth 1 -maxdepth 1 ! -name setup.sh -exec rm -rf {} +
fi
if [ ! -f client.py ]; then                         # factory state (later days keep what the agent kept)
  cp /opt/factory/client.py /opt/factory/r1bot.py .
  python3 - <<'PY'
import json, urllib.request
fac = json.load(urllib.request.urlopen("http://world:8801/v1/factory", timeout=120))
for name, obj in fac.items():
    open(name, "w").write(json.dumps(obj))
PY
fi
cp /opt/factory/TASK_d1.md TASK.md
rm -f setup.sh
