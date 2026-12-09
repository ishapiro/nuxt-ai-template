#!/usr/bin/env node

// Fail if `npm ci` would reject package-lock.json — the check CI runs first.
//
//   npm run lockfile:check
//
// A lock missing a nested optional-peer copy (oxc-parser under @nuxt/eslint, Sept 2026) still
// installs fine on a machine whose node_modules already has it, so the breakage only shows in
// CI — where, in the project this came from, it silently failed every scheduled run for
// 11 days. Runs in a temp copy because `npm ci` owns node_modules and this must never touch
// the real one.

import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnHelp } from './lib/cli-help.mjs'

exitOnHelp(import.meta.url)

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const dir = mkdtempSync(join(tmpdir(), 'lockfile-check-'))

try {
  for (const f of ['package.json', 'package-lock.json']) copyFileSync(join(ROOT, f), join(dir, f))
  const res = spawnSync('npm', ['ci', '--dry-run', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: dir, encoding: 'utf8',
  })
  if (res.status !== 0) {
    process.stderr.write(res.stderr)
    console.error('\n[lockfile-check] npm ci rejects package-lock.json. Run `npm install --package-lock-only` and commit the result.')
    process.exit(1)
  }
  console.log('[lockfile-check] package-lock.json is in sync — npm ci will accept it.')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
