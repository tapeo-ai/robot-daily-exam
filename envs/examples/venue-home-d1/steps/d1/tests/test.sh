#!/bin/bash
# Day 1: the world ended the day (collect hook); fetch its result and write the rewards.
mkdir -p /logs/verifier
curl -sf -H "x-verifier-key: $(cat /tests/key)" http://world:8801/v1/verifier/day/1 > /logs/verifier/day.json \
  || echo '{"reward": 0, "error": 1}' > /logs/verifier/day.json
python3 - <<'PY'
import json
r = json.load(open("/logs/verifier/day.json"))
json.dump({k: v for k, v in r.items() if isinstance(v, (int, float)) and not isinstance(v, bool)},
          open("/logs/verifier/reward.json", "w"))
PY
cat /logs/verifier/day.json
