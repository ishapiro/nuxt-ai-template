#!/usr/bin/env node
// `npm run help`: what every npm script does.
//
//   npm run help                 # every script, grouped by section
//   npm run help -- deploy db    # only scripts matching every word
//   npm run help -- --list       # one line per script
//
// Text and layout live in scripts/lib/script-help.mjs; descriptions in scripts/lib/script-catalog.mjs.

import { readFileSync } from 'node:fs'
import { buildEntries, filterEntries, listLines, renderLines } from './lib/script-help.mjs'
import { exitOnHelp } from './lib/cli-help.mjs'

exitOnHelp(import.meta.url)

const args = process.argv.slice(2)
const filter = args.filter((a) => !a.startsWith('--')).join(' ')
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const entries = filterEntries(buildEntries(pkg.scripts), filter)

if (!entries.length) {
  console.log(`No scripts match "${filter}". Try npm run help with no words.`)
  process.exit(0)
}

const width = process.stdout.columns || Number(process.env.COLUMNS) || 80
const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR
const lines = args.includes('--list') ? listLines(entries, width) : renderLines(entries, { width, color }).map((l) => l.text)
process.stdout.write(`${lines.join('\n')}\n`)
