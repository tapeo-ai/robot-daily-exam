#!/bin/bash
# Reference solution: the whole day in one go, with the robot's own calls only (see solve.py).
set -e
unset HTTP_PROXY http_proxy HTTPS_PROXY https_proxy      # (the robot is on the local network)
HERE="$(cd "$(dirname "$0")" && pwd)"
cd /home/robot
python "$HERE/solve.py"
