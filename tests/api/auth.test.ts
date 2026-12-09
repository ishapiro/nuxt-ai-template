import { ApiClient, uniqueEmail } from '../helpers/api'

const PASSWORD = 'correct horse battery'

async function signInWithCode(client: ApiClient, email: string): Promise<void> {
  const requested = await client.post('/api/auth/email/request', { email })
  // 201: a code was created and mailed.
  expect(requested.status).toBe(201)
  expect(requested.json.mode).toBe('code')
  // devCode is returned only on a developer machine / test server (isLocalEnv).
  const code = requested.json.devCode as string
  expect(code).toMatch(/^[A-Z0-9]{6}$/)
  const verified = await client.post('/api/auth/email/verify', { email, code })
  // 201 when the code created the account, 200 when it signed an existing one in.
  expect([200, 201]).toContain(verified.status)
}

describe('email code sign-in', () => {
  it('creates the account and signs it in', async () => {
    const client = new ApiClient()
    const email = uniqueEmail('code')
    await signInWithCode(client, email)
    const { json } = await client.get('/api/auth/session')
    expect(json.user).toMatchObject({ email, role: 'user', hasPassword: false })
  })

  it('answers malformed input with 422, not a server error', async () => {
    const client = new ApiClient()
    expect((await client.post('/api/auth/email/request', { email: 123 })).status).toBe(422)
    expect((await client.post('/api/auth/email/verify', { email: uniqueEmail('bad'), code: { a: 1 } })).status).toBe(422)
    expect((await client.post('/api/auth/password/login', { email: uniqueEmail('bad'), password: ['x'] })).status).toBe(422)
  })

  it('lets someone who just signed in by code replace a forgotten password', async () => {
    const client = new ApiClient()
    const email = uniqueEmail('forgot')
    await signInWithCode(client, email)
    expect((await client.post('/api/account/password', { password: PASSWORD, confirmPassword: PASSWORD })).status).toBe(200)

    // A fresh code sign-in: the old password is not asked for.
    const again = new ApiClient()
    const requested = await again.post('/api/auth/email/request', { email, force: true })
    await again.post('/api/auth/email/verify', { email, code: requested.json.devCode })
    expect((await again.get('/api/auth/session')).json.user).toMatchObject({ hasPassword: true, canResetPassword: true })
    const replaced = 'another horse battery'
    expect((await again.post('/api/account/password', { password: replaced, confirmPassword: replaced })).status).toBe(200)

    // A password sign-in is not that proof: changing it again needs the current password.
    const byPassword = new ApiClient()
    expect((await byPassword.post('/api/auth/password/login', { email, password: replaced })).status).toBe(200)
    expect((await byPassword.post('/api/account/password', { password: PASSWORD, confirmPassword: PASSWORD })).status).toBe(422)
  })

  it('refuses a wrong code without signing in', async () => {
    const client = new ApiClient()
    const email = uniqueEmail('wrong')
    await client.post('/api/auth/email/request', { email })
    const { status } = await client.post('/api/auth/email/verify', { email, code: 'ZZZZZZ' })
    expect(status).toBe(401)
    expect((await client.get('/api/auth/session')).json.user).toBeNull()
  })

  it('ties a code to the browser that asked for it', async () => {
    const owner = new ApiClient()
    const email = uniqueEmail('bound')
    const code = (await owner.post('/api/auth/email/request', { email })).json.devCode as string

    // Another browser can neither use the code nor spend its five attempts with wrong guesses.
    const stranger = new ApiClient()
    expect((await stranger.post('/api/auth/email/verify', { email, code })).status).toBe(400)
    for (let i = 0; i < 6; i++) await stranger.post('/api/auth/email/verify', { email, code: 'ZZZZZZ' })

    expect([200, 201]).toContain((await owner.post('/api/auth/email/verify', { email, code })).status)
  })

  it('sends a Google-hosted address to Google instead of mailing a code', async () => {
    const { json } = await new ApiClient().post('/api/auth/email/request', { email: uniqueEmail('g').replace('.test', '.gtest') })
    expect(json.mode).toBe('google')
  })
})

describe('password sign-in', () => {
  it('sets a password, then signs in with it', async () => {
    const email = uniqueEmail('pw')
    const first = new ApiClient()
    await signInWithCode(first, email)
    const set = await first.post('/api/account/password', { password: PASSWORD, confirmPassword: PASSWORD })
    expect(set.status).toBe(200)

    // The address now asks for the password rather than mailing a code.
    expect((await new ApiClient().post('/api/auth/email/request', { email })).json.mode).toBe('password')

    const wrong = await new ApiClient().post('/api/auth/password/login', { email, password: 'not the password' })
    expect(wrong.status).toBe(401)

    const second = new ApiClient()
    expect((await second.post('/api/auth/password/login', { email, password: PASSWORD })).status).toBe(200)
    expect((await second.get('/api/auth/session')).json.user).toMatchObject({ email, hasPassword: true })
  })

  it('holds the attempt limit against a burst of parallel guesses', async () => {
    // 10 failures per address per 15 minutes. Sent all at once, exactly 10 may be judged.
    const email = uniqueEmail('burst')
    const results = await Promise.all(
      Array.from({ length: 25 }, () => new ApiClient().post('/api/auth/password/login', { email, password: 'not the password' })),
    )
    const statuses = results.map((r) => r.status)
    expect(statuses.filter((s) => s === 401)).toHaveLength(10)
    expect(statuses.filter((s) => s === 429)).toHaveLength(15)
  })

  it('counts wrong guesses at the current password, and a right one does not', async () => {
    const client = new ApiClient()
    const email = uniqueEmail('current')
    await signInWithCode(client, email)
    await client.post('/api/account/password', { password: PASSWORD, confirmPassword: PASSWORD })
    const byPassword = new ApiClient()
    await byPassword.post('/api/auth/password/login', { email, password: PASSWORD })

    const next = 'another horse battery'
    const wrong = await byPassword.post('/api/account/password', { currentPassword: 'not it', password: next, confirmPassword: next })
    expect(wrong.status).toBe(422)
    const right = await byPassword.post('/api/account/password', { currentPassword: PASSWORD, password: next, confirmPassword: next })
    expect(right.status).toBe(200)
  })

  it('rejects a weak password', async () => {
    const client = new ApiClient()
    await signInWithCode(client, uniqueEmail('weak'))
    const { status } = await client.post('/api/account/password', { password: 'short', confirmPassword: 'short' })
    expect(status).toBe(422)
  })
})

describe('request hardening', () => {
  it('refuses a cross-site write', async () => {
    const { status } = await new ApiClient().post('/api/auth/email/request', { email: uniqueEmail() }, { 'sec-fetch-site': 'cross-site' })
    expect(status).toBe(403)
  })

  it('refuses a body over 64 KB', async () => {
    const { status } = await new ApiClient().post('/api/auth/email/request', JSON.stringify({ email: 'a'.repeat(70_000) }))
    expect(status).toBe(413)
  })
})
