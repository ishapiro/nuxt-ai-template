// Pure layout for `npm run help`: turns package.json scripts + scripts/lib/script-catalog.mjs into
// display lines for a given terminal width. scripts/help.mjs owns the output; this owns the text,
// so tests/unit/script-help.test.ts can check it at any width without a TTY.
//
// The layout is stacked (name, then indented description, then the command) rather than columns,
// so the same output reads on a 36-column phone terminal and a 200-column desktop one.

import { BADGES, SECTIONS } from './script-catalog.mjs'

const INDENT = '  '
const MIN_WIDTH = 20

const STYLE = {
  section: ['\x1b[1;35m', '\x1b[0m'],
  name: ['\x1b[1;36m', '\x1b[0m'],
  badge: ['\x1b[33m', '\x1b[0m'],
  body: ['', ''],
  command: ['\x1b[2m', '\x1b[0m'],
  blank: ['', ''],
}

/** Every described script, in display order. Entries whose script is missing from package.json are dropped. */
export function buildEntries(pkgScripts, sections = SECTIONS) {
  const out = []
  for (const section of sections) {
    for (const s of section.scripts) {
      if (!(s.name in pkgScripts)) continue
      out.push({ section: section.title, name: s.name, summary: s.summary, detail: s.detail ?? '', badges: s.badges ?? [], command: pkgScripts[s.name] })
    }
  }
  return out
}

/** Names described by the catalog, for the coverage guard. */
export function describedNames(sections = SECTIONS) {
  return sections.flatMap((s) => s.scripts).map((s) => s.name)
}

/** Keeps entries matching every whitespace-separated word, case-insensitively. */
export function filterEntries(entries, term) {
  const words = String(term ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return entries
  return entries.filter((e) => {
    const hay = [e.section, e.name, e.summary, e.detail, e.command, ...e.badges.map((b) => BADGES[b])].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** Word-wraps plain text to `width`, prefixing every line with `indent`. Over-long words are split. */
export function wrap(text, width, indent = '') {
  const room = Math.max(1, width - indent.length)
  const lines = []
  let line = ''
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (word.length > room) {
      if (line) { lines.push(line); line = '' }
      lines.push(word.slice(0, room))
      word = word.slice(room)
    }
    if (!line) line = word
    else if (line.length + 1 + word.length <= room) line += ` ${word}`
    else { lines.push(line); line = word }
  }
  if (line) lines.push(line)
  return lines.map((l) => indent + l)
}

function truncate(text, width) {
  return text.length <= width ? text : `${text.slice(0, Math.max(0, width - 1))}…`
}

/**
 * @returns {{ text: string, plain: string, kind: string, section: string, name: string | null }[]}
 * `plain` is the unstyled text; its length never exceeds `width`.
 */
export function renderLines(entries, { width = 80, color = false } = {}) {
  const w = Math.max(MIN_WIDTH, width)
  const out = []
  const push = (plain, kind, section, name = null) => {
    const [open, close] = color && plain ? STYLE[kind] : ['', '']
    out.push({ text: open + plain + close, plain, kind, section, name })
  }

  let current = null
  for (const e of entries) {
    if (e.section !== current) {
      current = e.section
      const head = `── ${e.section} `
      push(truncate(head.padEnd(w, '─'), w), 'section', e.section)
      push('', 'blank', e.section)
    }
    push(truncate(`npm run ${e.name}`, w), 'name', e.section, e.name)
    for (const b of e.badges) for (const l of wrap(`! ${BADGES[b]}`, w, INDENT)) push(l, 'badge', e.section, e.name)
    for (const l of wrap(e.summary, w, INDENT)) push(l, 'body', e.section, e.name)
    if (e.detail) for (const l of wrap(e.detail, w, INDENT)) push(l, 'body', e.section, e.name)
    push(truncate(`${INDENT}$ ${e.command}`, w), 'command', e.section, e.name)
    push('', 'blank', e.section, e.name)
  }
  if (out.length && out[out.length - 1].kind === 'blank') out.pop()
  return out
}

/** One line per script: name padded, then summary, cut to width. */
export function listLines(entries, width = 80) {
  const pad = Math.min(28, Math.max(...entries.map((e) => e.name.length), 0) + 2)
  return entries.map((e) => truncate(`${e.name.padEnd(pad)}${e.summary}`, Math.max(MIN_WIDTH, width)))
}
