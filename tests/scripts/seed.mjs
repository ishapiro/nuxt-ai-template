#!/usr/bin/env node
// Seeds the TEST database (.wrangler/test-state) with the accounts the suites sign in as.
// Idempotent: re-running restores the accounts to their seeded state (admin, enabled, no
// password) without touching anything else. Called by the Jest and Playwright global setups.
//
//   node tests/scripts/seed.mjs

import { execFileSync } from 'node:child_process'
import { exitOnHelp } from '../../scripts/lib/cli-help.mjs'
import { SEED_USERS, TEST_STATE } from './test-env.mjs'

exitOnHelp(import.meta.url)

// method 'test' passes the admin-must-use-Google rule (server/utils/auth.ts), so no Google
// account is needed to sign in as the seeded admin.
const statements = Object.values(SEED_USERS).map(({ email, name, role }) => `
INSERT INTO users (email, name, google_sub, role, created_at, session_version)
VALUES ('${email}', '${name}', 'pending:seed-${email}', '${role}', unixepoch(), 0)
ON CONFLICT(email) DO UPDATE SET name = excluded.name, role = excluded.role,
  disabled_at = NULL, deleted_at = NULL, password_hash = NULL;`).join('\n')

execFileSync('npx', ['wrangler', 'd1', 'execute', 'app-db', '--local', '--persist-to', TEST_STATE, '--command', statements], { stdio: ['ignore', 'ignore', 'inherit'] })
console.log(`[seed] Seeded ${Object.keys(SEED_USERS).length} test accounts.`)
