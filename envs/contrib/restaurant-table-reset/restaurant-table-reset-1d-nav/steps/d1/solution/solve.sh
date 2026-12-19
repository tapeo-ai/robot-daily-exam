#!/usr/bin/env bash
set -euo pipefail
unset HTTP_PROXY http_proxy
exec python3 "$(dirname "$0")/solve.py"
