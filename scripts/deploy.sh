#!/usr/bin/env bash
# Build and deploy the Worker to PRODUCTION.
#
#   npm run deploy
#
# Run by you, never by an agent. Before deploying, check for pending production migrations:
#   node scripts/db-migrate.mjs --remote --check     # exit 2 = pending
# and apply them with npm run db:migrate:remote first if the new code needs them.
source "$(dirname "$0")/lib/sh-help.sh"
exit_on_help "$0" "$@"
set -euo pipefail
cd "$(dirname "$0")/.."

npx nuxt build
npx wrangler deploy
