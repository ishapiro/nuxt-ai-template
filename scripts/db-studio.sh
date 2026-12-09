#!/usr/bin/env bash
# Open Drizzle Studio against the local D1 SQLite file.
# Requires DRIZZLE_DB_URL to point at your local SQLite path.
#
# Find your local D1 file:
#   ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/
#
# Then run:
#   DRIZZLE_DB_URL="file:/absolute/path/to/xxx.sqlite" npm run db:studio
source "$(dirname "$0")/lib/sh-help.sh"
exit_on_help "$0" "$@"
set -e
cd "$(dirname "$0")/.."
if [ -z "$DRIZZLE_DB_URL" ]; then
  echo "Set DRIZZLE_DB_URL to your local D1 SQLite path first."
  echo "Example: DRIZZLE_DB_URL=\"file:\$(pwd)/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/xxx.sqlite\" npm run db:studio"
  exit 1
fi
npx drizzle-kit studio
