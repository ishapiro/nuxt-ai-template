import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

// The help modules are .mjs and this config compiles to CommonJS, which Jest will not let
// require() — so each case runs them in a child node process.
const HELP = path.resolve(__dirname, '../../scripts/lib/script-help.mjs')
const CATALOG = path.resolve(__dirname, '../../scripts/lib/script-catalog.mjs')
const PKG = path.resolve(__dirname, '../../package.json')

interface Line { text: string, plain: string, kind: string, section: string, name: string | null }
interface Entry { name: string, badges: string[] }

function inHelp<T>(expression: string): T {
  const code = `Promise.all([import(${JSON.stringify(HELP)}), import(${JSON.stringify(CATALOG)})]).then(([m, c]) => console.log(JSON.stringify(${expression})))`
  return JSON.parse(execFileSync('node', ['-e', code], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })) as T
}

const scripts: Record<string, string> = JSON.parse(fs.readFileSync(PKG, 'utf8')).scripts
const scriptsJson = JSON.stringify(scripts)

// npm run help is only useful if it is complete. A script added without a catalog entry would be
// silently missing from the pager, so the guard is here rather than in review.
describe('npm run help catalog', () => {
  const described = inHelp<string[]>('m.describedNames()')

  it('describes every package.json script', () => {
    expect(Object.keys(scripts).filter((name) => !described.includes(name))).toEqual([])
  })

  it('describes no script that does not exist', () => {
    expect(described.filter((name) => !(name in scripts))).toEqual([])
  })

  it('describes each script once', () => {
    expect(described.filter((name, i) => described.indexOf(name) !== i)).toEqual([])
  })

  it('uses only declared badges', () => {
    const { badges, entries } = inHelp<{ badges: string[], entries: Entry[] }>(`({ badges: Object.keys(c.BADGES), entries: m.buildEntries(${scriptsJson}) })`)
    expect(entries.flatMap((e) => e.badges).filter((b) => !badges.includes(b))).toEqual([])
  })

  it('flags every deploy as user-run and Cloudflare-bound', () => {
    const entries = inHelp<Entry[]>(`m.buildEntries(${scriptsJson})`)
    for (const e of entries.filter((x) => x.name.startsWith('deploy'))) {
      expect(e.badges).toEqual(expect.arrayContaining(['cloudflare', 'you-run']))
    }
  })
})

describe('npm run help layout', () => {
  it.each([20, 36, 80, 160])('never writes a line wider than %i columns', (width) => {
    const lines = inHelp<Line[]>(`m.renderLines(m.buildEntries(${scriptsJson}), { width: ${width}, color: true })`)
    expect(lines.filter((l) => l.plain.length > width).map((l) => l.plain)).toEqual([])
  })

  it('starts every section with a header line', () => {
    const lines = inHelp<Line[]>(`m.renderLines(m.buildEntries(${scriptsJson}), { width: 80 })`)
    const sections = [...new Set(lines.map((l) => l.section))]
    expect(lines.filter((l) => l.kind === 'section').map((l) => l.section)).toEqual(sections)
  })

  it('narrows to scripts matching every word', () => {
    const names = inHelp<string[]>(`m.filterEntries(m.buildEntries(${scriptsJson}), 'migrate remote').map((e) => e.name)`)
    expect(names).toEqual(expect.arrayContaining(['db:migrate:remote']))
    expect(names).not.toContain('dev')
  })

  it('wraps long words instead of overflowing', () => {
    expect(inHelp<string[]>(`m.wrap('a ${'x'.repeat(25)} b', 12, '  ')`)).toEqual(['  a', '  xxxxxxxxxx', '  xxxxxxxxxx', '  xxxxx b'])
  })
})
