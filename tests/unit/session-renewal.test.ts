import { createSession, SESSION_RENEW_AFTER_SECONDS, sessionRenewalDue } from '../../server/utils/session'

// jose ships ESM only; record the claims the token would carry instead of signing it.
const signedClaims: Record<string, unknown>[] = []
jest.mock('jose', () => ({
  SignJWT: class {
    constructor(claims: Record<string, unknown>) { signedClaims.push(claims) }
    setProtectedHeader() { return this }
    setAudience() { return this }
    setIssuedAt() { return this }
    setExpirationTime() { return this }
    async sign() { return 'token' }
  },
  jwtVerify: jest.fn(),
}))

// Rolling login: a token is re-issued once it is 3 days old, but the sign-in time it carries
// never moves — the first-password check (server/api/account/password.post.ts) reads it, and a
// renewed cookie must not pass as a fresh sign-in.

const secret = 'test-secret'
const DAY = 24 * 60 * 60

describe('sessionRenewalDue', () => {
  it('renews at 3 days, not before', () => {
    const now = 1_800_000_000
    expect(SESSION_RENEW_AFTER_SECONDS).toBe(3 * DAY)
    expect(sessionRenewalDue(now - 3 * DAY + 1, now)).toBe(false)
    expect(sessionRenewalDue(now - 3 * DAY, now)).toBe(true)
    expect(sessionRenewalDue(undefined, now)).toBe(true)
  })
})

describe('signedInAt', () => {
  const base = { sub: 7, email: 'a@example.test', name: null, phone: null, role: 'user' as const, ver: 0, method: 'email' as const }

  it('is stamped at sign-in', async () => {
    const before = Math.floor(Date.now() / 1000)
    await createSession(base, secret, 7 * DAY)
    expect(signedClaims.at(-1)?.signedInAt).toBeGreaterThanOrEqual(before)
  })

  it('survives a re-issue, and a stale iat is never copied in', async () => {
    const signedInAt = Math.floor(Date.now() / 1000) - 5 * DAY
    await createSession({ ...base, signedInAt, iat: signedInAt + DAY }, secret, 7 * DAY)
    expect(signedClaims.at(-1)?.signedInAt).toBe(signedInAt)
    expect(signedClaims.at(-1)).not.toHaveProperty('iat')
  })
})
