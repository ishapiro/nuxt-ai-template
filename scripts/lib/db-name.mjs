// The D1 database name every db script passes to wrangler: `database_name` in wrangler.toml, so
// renaming the database is one edit there. DB_NAME overrides it.
//
// Run directly, prints the name (scripts/db-set-admin.sh reads it that way).

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

export function databaseName() {
  if (process.env.DB_NAME) return process.env.DB_NAME
  const file = join(ROOT, 'wrangler.toml')
  if (!existsSync(file)) {
    console.error('wrangler.toml not found. Run `npm run setup` (or copy wrangler.toml.example to wrangler.toml) first.')
    process.exit(1)
  }
  const match = readFileSync(file, 'utf8').match(/^\s*database_name\s*=\s*"([^"]+)"/m)
  if (!match) {
    console.error('No database_name found in wrangler.toml — add it under [[d1_databases]].')
    process.exit(1)
  }
  return match[1]
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(databaseName())
