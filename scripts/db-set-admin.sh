#!/usr/bin/env bash
# Make a user an admin in the LOCAL database. The user must already exist: sign in once first.
#
#   npm run db:set-admin -- you@example.com
#
# Production: see README "Make the first admin" (a wrangler command you run yourself).
source "$(dirname "$0")/lib/sh-help.sh"
exit_on_help "$0" "$@"
set -euo pipefail
EMAIL="${1:-}"
if [ -z "$EMAIL" ]; then
  echo "Usage: npm run db:set-admin -- you@example.com"
  exit 1
fi
cd "$(dirname "$0")/.."
DATABASE_NAME="$(node scripts/lib/db-name.mjs)"
Q="'"
SAFE_EMAIL="${EMAIL//$Q/$Q$Q}"
RESULT="$(npx wrangler d1 execute "$DATABASE_NAME" --local --json --command "UPDATE users SET role = 'admin' WHERE lower(email) = lower('$SAFE_EMAIL') RETURNING id")"
if ! echo "$RESULT" | grep -q '"id"'; then
  echo "No user with the email $EMAIL in the local database. Sign in once at http://localhost:8787/login first."
  exit 1
fi
echo "Done. $EMAIL is now an admin (local database). Reload the page to see the Admin link."
