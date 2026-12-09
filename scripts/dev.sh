#!/usr/bin/env bash
# Run the app locally on http://localhost:8787.
#
#   npm run dev
#
# Checks the port is free, applies pending migrations to the LOCAL D1, builds, copies .dev.vars
# beside the build (wrangler dev serves .output, not your source — re-run after edits), then
# starts Wrangler. Touches nothing remote.
source "$(dirname "$0")/lib/sh-help.sh"
exit_on_help "$0" "$@"
set -euo pipefail
cd "$(dirname "$0")/.."

bash scripts/check-port.sh 8787
node scripts/db-migrate.mjs
npx nuxt build
if [ -f .dev.vars ]; then cp .dev.vars .output/.dev.vars; fi
npx wrangler dev
