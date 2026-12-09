import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import { getSessionCookie, renewSession, sessionRenewalDue, verifySession, type SessionPayload, type SignInMethod } from '~/server/utils/session'
import { users } from '~/server/utils/db/schema'
import { isLocalEnv } from '~/utils/app-env'

// One handler often asks for the session several times (a guard, then a scope helper). The
// account row is read once per request and shared.
const resolvedSessions = new WeakMap<H3Event, Promise<SessionPayload | null>>()

export function getOptionalSession(event: H3Event): Promise<SessionPayload | null> {
  let pending = resolvedSessions.get(event)
  if (!pending) {
    pending = resolveSession(event)
    resolvedSessions.set(event, pending)
  }
  return pending
}

// The token only proves who signed in. Whether that account may still act, and as what, is
// read from its row on every request — so a disable, delete, demotion or password change
// takes effect immediately instead of when the 7-day token expires. The role in the token is
// never trusted.
async function resolveSession(event: H3Event): Promise<SessionPayload | null> {
  const { sessionSecret, sessionCookieName, appEnv } = useRuntimeConfig(event)
  if (!sessionSecret) return null
  const token = getSessionCookie(event, sessionCookieName)
  if (!token) return null
  const payload = await verifySession(token, sessionSecret)
  if (!payload || !Number.isInteger(payload.sub)) return null

  const db = useDb(event)
  const [account] = await db
    .select({ role: users.role, deletedAt: users.deletedAt, disabledAt: users.disabledAt, sessionVersion: users.sessionVersion })
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1)
  if (!account || account.deletedAt || account.disabledAt || account.sessionVersion !== payload.ver) return null
  // An admin account is only as strong as how it signed in. Google sign-in carries Google's own
  // second factor; a password or an emailed code does not. So an admin session must come from
  // Google — including a session that began as a user's and was promoted since.
  if (!signInMethodAllowed(account.role, payload.method, appEnv)) return null

  if (sessionRenewalDue(payload.iat, Math.floor(Date.now() / 1000))) await renewSession(event, payload, account.role)

  return { ...payload, role: account.role }
}

const ADMIN_SIGN_IN_METHODS = new Set<string>(['google', 'test'])

// On a developer machine (NUXT_APP_ENV development or test) any method will do, so the admin
// pages can be built and tested before a Google OAuth client exists. Nowhere else.
export function signInMethodAllowed(role: string, method: SignInMethod | undefined, appEnv: unknown): boolean {
  return role !== 'admin' || isLocalEnv(appEnv) || ADMIN_SIGN_IN_METHODS.has(method ?? '')
}

// The single refusal every non-Google login route gives an admin account. Call it only after
// the caller has proven the credential, so it discloses nothing to someone who has not.
export function assertSignInMethod(event: H3Event, role: string, method: SignInMethod): void {
  if (signInMethodAllowed(role, method, useRuntimeConfig(event).appEnv)) return
  throw createError({
    statusCode: 403,
    message: 'Admin accounts sign in with Google. Use "Continue with Google" with this address.',
    data: { code: 'admin_google_only' },
  })
}

// The single 403 every login path throws for a disabled or soft-deleted account. The `code`
// lets the login page show a specific message — an error string alone cannot carry one.
export function accountDisabledError() {
  return createError({
    statusCode: 403,
    message: 'This account has been disabled.',
    data: { code: 'account_disabled' },
  })
}

export async function requireSession(event: H3Event): Promise<SessionPayload> {
  const session = await getOptionalSession(event)
  if (!session) {
    throw createError({ statusCode: 401, message: 'Unauthorized' })
  }
  return session
}

export async function requireAdmin(event: H3Event): Promise<SessionPayload> {
  const session = await requireSession(event)
  if (session.role !== 'admin') {
    throw createError({ statusCode: 403, message: 'Forbidden' })
  }
  return session
}
