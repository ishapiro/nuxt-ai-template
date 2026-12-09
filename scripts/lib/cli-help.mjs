// `--help` / `-h` for every npm script: prints the script's own header comment and exits 0.
// The header is the usage text already, so help can't drift from it. Call exitOnHelp() before
// any side effect — a script that ignores an unknown flag would otherwise just run (in the
// project this came from, `<script> -- --help` once started a real remote test run).

import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function headerComment(source) {
  const lines = source.split('\n')
  let i = lines[0]?.startsWith('#!') ? 1 : 0
  while (i < lines.length && lines[i].trim() === '') i++
  const out = []
  for (; i < lines.length && lines[i].startsWith('//'); i++) out.push(lines[i].replace(/^\/\/ ?/, ''))
  return out.join('\n').trimEnd()
}

export function wantsHelp(argv) {
  return argv.includes('--help') || argv.includes('-h')
}

function isMain(metaUrl) {
  if (!process.argv[1]) return false
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(metaUrl))
  } catch {
    return false
  }
}

// Only when this module is the entry point: some scripts (run-lock.mjs) are also imported as modules.
export function exitOnHelp(metaUrl, extra = '', argv = process.argv.slice(2)) {
  if (!isMain(metaUrl) || !wantsHelp(argv)) return
  const text = headerComment(readFileSync(fileURLToPath(metaUrl), 'utf8'))
  console.log(`${text}${extra ? `\n\n${extra}` : ''}\n`)
  process.exit(0)
}
