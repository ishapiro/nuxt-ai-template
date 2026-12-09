#!/usr/bin/env bash
# Promote a user to admin by email address.
# Usage: npm run db:set-admin -- your@email.com
#
# REPLACE: Change 'app-db' to match database_name in your wrangler.toml.
source "$(dirname "$0")/lib/sh-help.sh"
exit_on_help "$0" "$@"
set -e
EMAIL="${1:-}"
if [ -z "$EMAIL" ]; then
  echo "Usage: npm run db:set-admin -- your@email.com"
  exit 1
fi
cd "$(dirname "$0")/.."
# REPLACE: Change 'app-db' to match database_name in your wrangler.toml, or set DB_NAME env var
DATABASE_NAME="${DB_NAME:-app-db}"
Q="'"
SAFE_EMAIL="${EMAIL//$Q/$Q$Q}"
npx wrangler d1 execute "$DATABASE_NAME" --local --command "UPDATE users SET role = 'admin' WHERE lower(email) = lower('$SAFE_EMAIL')"
echo "Done. $EMAIL is now an admin (local DB)."
echo "To promote in production: change --local to --remote above."
