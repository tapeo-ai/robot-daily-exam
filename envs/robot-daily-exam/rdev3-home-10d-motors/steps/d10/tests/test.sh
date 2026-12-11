#!/bin/bash
# Day 10: the world ended the day (collect hook); fetch its result and write the rewards.
mkdir -p /logs/verifier
if [ -f /tmp/.rde_model_bad ]; then     # check/gate.py: the examinee's model could not be called. No score, the exam stops
  cat /tmp/.rde_model_bad; exit 1
fi
curl -sf -H "x-verifier-key: $(cat /tests/key)" http://world:8801/v1/verifier/day/10 > /logs/verifier/day.json \
  || echo '{"reward": 0, "error": 1}' > /logs/verifier/day.json
python3 - <<'PY'
import json
r = json.load(open("/logs/verifier/day.json"))
json.dump({k: v for k, v in r.items() if isinstance(v, (int, float)) and not isinstance(v, bool)},
          open("/logs/verifier/reward.json", "w"))
PY
cat /logs/verifier/day.json
rm -f /tests/key /logs/verifier/day.json     # nothing of the scoring stays where the examinee works tomorrow
