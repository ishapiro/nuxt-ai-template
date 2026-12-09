#!/usr/bin/env bash
# Guards npm run dev against "port already in use" errors.
# Usage: bash scripts/check-port.sh 8787
source "$(dirname "$0")/lib/sh-help.sh"
exit_on_help "$0" "$@"
PORT="${1:-8787}"
if lsof -iTCP:"$PORT" -sTCP:LISTEN -t >/dev/null 2>&1; then
  echo ""
  echo "Error: port $PORT is already in use."
  echo "Stop the existing process first, or use a different port."
  echo ""
  exit 1
fi
