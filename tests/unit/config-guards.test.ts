import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

// Each of these is a rule a single careless line would break without any other test noticing.
const ROOT = path.resolve(__dirname, '../..')

function sourceFiles(dir: string, extensions: string[]): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full, extensions)
    return extensions.some((ext) => name.endsWith(ext)) ? [path.relative(ROOT, full)] : []
  })
}

const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8')
const serverFiles = sourceFiles(path.join(ROOT, 'server'), ['.ts'])

describe('runtime config', () => {
  it('defaults appEnv to the unset marker, never to production', () => {
    const config = read('nuxt.config.ts')
    expect(config).toMatch(/appEnv: UNSET_APP_ENV,/)
    expect(config).not.toMatch(/appEnv: 'production'/)
  })

  // NUXT_* env values arrive as strings and Nuxt coerces them by the default's type: a default of
  // '' or 'false' would leave "false" a truthy string.
  it('declares boolean flags with real boolean defaults', () => {
    expect(read('nuxt.config.ts')).toMatch(/emailMock: false,/)
  })
})

describe('signed tokens', () => {
  it('every jwtVerify call names the algorithm it accepts', () => {
    const calls = serverFiles.flatMap((file) => (read(file).match(/jwtVerify\([^\n]*/g) ?? []).map((call) => `${file}: ${call}`))
    expect(calls.length).toBeGreaterThan(0)
    for (const call of calls) expect(call).toContain("algorithms: ['HS256']")
  })

  it('cookies are set through secureCookie, never the request protocol alone', () => {
    const offenders = serverFiles
      .filter((file) => /\bsetCookie\(/.test(read(file)) && !/secure: secureCookie\(event\)/.test(read(file)))
    expect(offenders).toEqual([])
  })
})

describe('test secret', () => {
  it('has no committed value', () => {
    expect(read('.dev.vars.example')).toMatch(/^NUXT_TEST_LOGIN_SECRET=$/m)
  })
})

describe('pages', () => {
  // pages/admin.vue beside pages/admin/ makes it the PARENT route of every admin page, which then
  // render only through its <NuxtPage /> — without one they silently show the parent instead.
  it('has no page file beside a directory of the same name', () => {
    const pages = sourceFiles(path.join(ROOT, 'pages'), ['.vue'])
    const clashes = pages.filter((file) => existsSync(path.join(ROOT, file.replace(/\.vue$/, ''))))
    expect(clashes).toEqual([])
  })
})

describe('GitHub workflows', () => {
  const workflows = sourceFiles(path.join(ROOT, '.github/workflows'), ['.yml'])

  it.each(workflows)('%s pins every action to a commit and reads the repository only', (file) => {
    const text = read(file)
    const uses = text.match(/uses:\s*\S+/g) ?? []
    expect(uses.length).toBeGreaterThan(0)
    for (const use of uses) expect(use).toMatch(/@[0-9a-f]{40}$/)
    expect(text).toMatch(/^permissions:\n {2}contents: read$/m)
  })
})
