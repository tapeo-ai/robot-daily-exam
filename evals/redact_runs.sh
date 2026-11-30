#!/bin/bash
# redact_runs.sh <runs dir>: before a run directory is copied anywhere or shown to anyone.
# An examinee that prints its own environment (models do, looking around) leaves its model key in Harbor's agent logs
# (steps/d<k>/agent/codex.txt, trajectory.json, sessions/). This replaces everything that looks like a key in the text
# files under <dir>, in place, and says how many files still hold one (0).
D=${1:?redact_runs.sh <runs dir>}
P='sk-[A-Za-z0-9._-]{16,}|ck_[A-Za-z0-9._-]{16,}'
grep -rIlE "$P" "$D" 2>/dev/null | while read -r f; do
  sed -i.bak -E "s/sk-[A-Za-z0-9._-]{16,}/sk-[REDACTED]/g; s/ck_[A-Za-z0-9._-]{16,}/ck_[REDACTED]/g" "$f" && rm -f "$f.bak"
done
echo "files still holding a key: $(grep -rIlE "$P" "$D" 2>/dev/null | wc -l | tr -d ' ')"
