#!/bin/sh
# The day is over (Harbor's collect hook in the examinee's container, run before the world ends the day): whatever
# the examinee left running ends with it. A harness that Harbor cut off at the time limit is not stopped by Harbor,
# and neither is a script left in the background: either would still be calling the robot beside tomorrow's examinee.
# Kept: the container's own processes (the session of process 1; nothing started from outside can join it) and this
# script's.
st() { sed 's/.*) //' "/proc/$1/stat" 2>/dev/null | cut -d' ' -f"$2"; }     # a field of /proc/<pid>/stat after the name
s1=$(st 1 4); me=$(st $$ 4)                                                  # (field 4: the session)
n=0
for pass in 1 2 3; do
  for d in /proc/[0-9]*; do
    p=${d#/proc/}
    s=$(st "$p" 4)
    [ -n "$s" ] || continue
    { [ "$s" = "$s1" ] || [ "$s" = "$me" ]; } && continue
    kill -9 "$p" 2>/dev/null && n=$((n + 1))
  done
  [ "$pass" = 3 ] || sleep 0.2 2>/dev/null || sleep 1
done
echo "day end: $n left-over processes of the examinee stopped"
