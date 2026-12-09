#!/usr/bin/env node

// Restore a file written by npm run db:backup into an EMPTY D1 database.
//
//   npm run db:restore -- db-backups/backup-2026-01-01T00-00-00-local.sql
//   npm run db:restore -- db-backups/backup-2026-01-01T00-00-00-remote.sql --remote
//
// The backup creates every table itself (the migration tracker included), so the target must
// have none: a database that already has tables refuses the file with "table … already exists"
// and is left unchanged. Locally, empty it by deleting .wrangler/state. For production, restore
// into a newly created database and point wrangler.toml at it.

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { exitOnHelp } from './lib/cli-help.mjs'
import { databaseName } from './lib/db-name.mjs'

exitOnHelp(import.meta.url)

const argv = process.argv.slice(2)
const isRemote = argv.includes('--remote')
const filePath = argv.find((a) => !a.startsWith('--'))

if (!filePath) {
  console.error('Usage: npm run db:restore -- <backup-file.sql> [--remote]')
  process.exit(1)
}
if (!existsSync(filePath)) {
  console.error(`File not found: ${filePath}`)
  process.exit(1)
}

console.log(`[db-restore] Restoring ${filePath} into the ${isRemote ? 'remote' : 'local'} D1…`)
execFileSync(
  'npx',
  ['wrangler', 'd1', 'execute', databaseName(), isRemote ? '--remote' : '--local', '--file', filePath, '--yes'],
  { stdio: 'inherit' },
)
console.log('[db-restore] Done.')
