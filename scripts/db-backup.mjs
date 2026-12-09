#!/usr/bin/env node

// Export a whole D1 database (schema and data) to one SQL file in db-backups/.
//
//   npm run db:backup           # the local D1
//   npm run db:backup:remote    # the production D1
//
// The file restores into an EMPTY database with npm run db:restore. db-backups/ is gitignored:
// a backup holds your users' email addresses and password hashes.

import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { exitOnHelp } from './lib/cli-help.mjs'
import { databaseName } from './lib/db-name.mjs'

exitOnHelp(import.meta.url)

const isRemote = process.argv.slice(2).includes('--remote')
const location = isRemote ? 'remote' : 'local'
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const outDir = 'db-backups'
const outFile = join(outDir, `backup-${timestamp}-${location}.sql`)

mkdirSync(outDir, { recursive: true })
console.log(`[db-backup] Exporting ${databaseName()} (${location})…`)
// A failed export throws, so the script exits non-zero rather than leaving a file that looks whole.
execFileSync('npx', ['wrangler', 'd1', 'export', databaseName(), `--${location}`, '--output', outFile], { stdio: 'inherit' })
console.log(`[db-backup] Done. Output: ${outFile}`)
