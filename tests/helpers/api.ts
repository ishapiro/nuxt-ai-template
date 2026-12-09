import { BASE_URL, readTestSecret } from './test-env'

export { BASE_URL, SEED_USERS } from './test-env'

function parseBody(text: string): Record<string, unknown> {
  if (!text) return {}
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return { raw: text }
  }
}

// A minimal cookie-carrying client: each instance is one browser's worth of cookies.
export class ApiClient {
  private cookies = new Map<string, string>()

  async request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';')
      const eq = pair!.indexOf('=')
      const name = pair!.slice(0, eq)
      const value = pair!.slice(eq + 1)
      if (value) this.cookies.set(name, value)
      else this.cookies.delete(name)
    }
    const text = await res.text()
    return { status: res.status, json: parseBody(text) }
  }

  get(path: string) { return this.request('GET', path) }
  post(path: string, body?: unknown, headers?: Record<string, string>) { return this.request('POST', path, body ?? {}, headers) }
  patch(path: string, body: unknown) { return this.request('PATCH', path, body) }

  async signInAs(email: string): Promise<void> {
    const { status, json } = await this.post('/api/auth/test-login', { testSecret: readTestSecret(), email })
    if (status !== 200) throw new Error(`test-login as ${email} failed: ${status} ${JSON.stringify(json)}`)
  }
}

// A fresh address per call, so per-address rate limits never carry across runs.
export function uniqueEmail(prefix = 'person'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`
}
