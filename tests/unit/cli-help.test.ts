import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Every npm script answers `npm run <name> -- --help` without doing anything. npm appends extra
// args to the LAST command of a chain, so a chain never sees the flag in time — `deploy -- --help`
// used to build and deploy — which is why no script may be a chain, and why each script file must
// handle the flag before any other statement (a script that ignored it would just run).
const ROOT = path.resolve(__dirname, '../..')
const SCRIPTS: Record<string, string> = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts

// npm runs this itself after install; it takes no arguments and only patches node_modules.
const EXEMPT = new Set(['postinstall'])
// Tools whose own --help short-circuits the command.
const NATIVE_HELP = /^(nuxt|eslint|drizzle-kit|playwright|npx (playwright|jest)|npx wrangler dev|gh workflow run) /

interface Target { kind: 'node' | 'bash', file: string }

const withoutEnv = (command: string): string => command.replace(/^(\w+=\S+\s+)+/, '')

function target(command: string): Target | null {
  const m = withoutEnv(command).match(/^(node|bash) (\S+\.(?:mjs|sh))\b/)
  return m ? { kind: m[1] as Target['kind'], file: m[2] } : null
}

// The help call must be the first statement after the header and imports.
function handlesHelpFirst({ kind, file }: Target): boolean {
  const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')
  const code = lines.filter((l) => l.trim() !== '' && !/^(#|\/\/)/.test(l))
  if (kind === 'bash') {
    const at = code.findIndex((l) => l === 'exit_on_help "$0" "$@"')
    return at !== -1 && code.slice(0, at).every((l) => /^(set |cd |source )/.test(l))
  }
  const statements = code.filter((l) => !/^(import |\s|\})/.test(l))
  return statements[0] === 'exitOnHelp(import.meta.url)' || statements[0]?.startsWith('exitOnHelp(import.meta.url,') === true
}

// No npx, wrangler, gh or credentials: a script that failed to stop at --help can reach nothing.
function sandboxEnv(): NodeJS.ProcessEnv {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-help-bin-'))
  for (const tool of ['node', 'bash', 'sh', 'sed', 'dirname', 'head', 'ls']) {
    const real = tool === 'node' ? process.execPath : execFileSync('which', [tool], { encoding: 'utf8' }).trim()
    fs.symlinkSync(real, path.join(bin, tool))
  }
  return { PATH: bin, HOME: fs.mkdtempSync(path.join(os.tmpdir(), 'cli-help-home-')) }
}

const RUNNABLE = Object.entries(SCRIPTS).filter(([name]) => !EXEMPT.has(name))

describe('npm scripts --help', () => {
  const env = sandboxEnv()

  it.each(RUNNABLE)('%s is a single command', (_name, command) => {
    expect(command).not.toMatch(/&&|\|\||;/)
    expect(target(command) !== null || NATIVE_HELP.test(withoutEnv(command))).toBe(true)
  })

  it.each(RUNNABLE.filter(([, c]) => target(c)))('%s stops at --help before doing anything', (_name, command) => {
    expect(handlesHelpFirst(target(command)!)).toBe(true)
    for (const flag of ['--help', '-h']) {
      const out = execFileSync('bash', ['-c', `${command} ${flag}`], { cwd: ROOT, env, encoding: 'utf8', timeout: 15_000 })
      expect(out.trim().length).toBeGreaterThan(20)
      expect(out).not.toMatch(/^(\/\/|# )/m)
    }
  })

  it('deploy refuses an unknown argument instead of deploying', () => {
    expect(() => execFileSync('bash', ['-c', `${SCRIPTS.deploy} --bogus`], { cwd: ROOT, env, stdio: 'pipe', timeout: 10_000 }))
      .toThrow(/Unknown argument: --bogus/)
  })

  it('importing a script module does not trigger its help', () => {
    const out = execFileSync('node', ['--input-type=module', '-e', "await import('./tests/scripts/run-lock.mjs'); console.log('imported')", '--', '--help'], { cwd: ROOT, encoding: 'utf8', timeout: 10_000 })
    expect(out.trim()).toBe('imported')
  })
})
