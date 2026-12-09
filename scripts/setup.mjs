#!/usr/bin/env node

// First-time local setup. Safe to re-run: it never overwrites a file or a value you set.
//
//   npm run setup
//
// - copies wrangler.toml.example to wrangler.toml (if missing)
// - copies .dev.vars.example to .dev.vars (if missing)
// - fills an empty NUXT_SESSION_SECRET in .dev.vars with a random value
//
// Touches nothing outside this folder and nothing on Cloudflare. After it, `npm run dev` works
// with no accounts; see README "Quick start".

import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { exitOnHelp } from './lib/cli-help.mjs'

exitOnHelp(import.meta.url)

for (const file of ['wrangler.toml', '.dev.vars']) {
  if (existsSync(file)) {
    console.log(`[setup] ${file} already exists — left as is`)
  } else {
    copyFileSync(`${file}.example`, file)
    console.log(`[setup] created ${file} from ${file}.example`)
  }
}

const vars = readFileSync('.dev.vars', 'utf8')
if (/^NUXT_SESSION_SECRET=\s*$/m.test(vars)) {
  writeFileSync('.dev.vars', vars.replace(/^NUXT_SESSION_SECRET=\s*$/m, `NUXT_SESSION_SECRET=${randomBytes(32).toString('hex')}`))
  console.log('[setup] generated NUXT_SESSION_SECRET in .dev.vars')
}

console.log('\n[setup] Done. Next: npm run dev, then open http://localhost:8787/login')
