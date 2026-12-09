#!/usr/bin/env bash
# Apply pending migrations to the LOCAL D1, then to the PRODUCTION D1.
#
#   npm run db:migrate:both
#
# Stops before production if the local run fails.
source "$(dirname "$0")/lib/sh-help.sh"
exit_on_help "$0" "$@"
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/db-migrate.mjs
node scripts/db-migrate.mjs --remote
