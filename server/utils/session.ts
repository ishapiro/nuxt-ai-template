import { deleteCookie, getCookie, getRequestHeader, getRequestURL, setCookie } from 'h3'
import { SignJWT, jwtVerify } from 'jose'
import { useRuntimeConfig } from 'nitropack/runtime'
import type { H3Event } from 'h3'
import type { UserRole } from '~/server/utils/db/schema'
import { isLocalEnv } from '~/utils/app-env'

// Safari refuses to store Secure cookies over plain HTTP (even on localhost).
// Check the actual protocol so cookies work in local dev on all browsers.
export function isHttps(event: H3Event): boolean {
  const proto = getRequestHeader(event, 'x-forwarded-proto')
  if (proto) return proto === 'https'
  return getRequestURL(event).protocol === 'https:'
}

// Only a developer's machine serves plain HTTP, so only there does the flag follow the request.
// Everywhere else it is unconditional: a deployed cookie must not lose Secure because a proxy
// header was missing or forged.
export function secureCookie(event: H3Event): boolean {
  return isLocalEnv(useRuntimeConfig(event).appEnv) ? isHttps(event) : true
}

// How the session was signed in. Admin sessions must come from Google (server/utils/auth.ts),
// so every login route records its method; 'test' is the test-only login route.
export type SignInMethod = 'google' | 'password' | 'email' | 'test'

export interface SessionPayload {
  sub: number   // user id
  email: string
  name: string | null
  role: UserRole
  // users.session_version at sign-in. getOptionalSession rejects the token once the row has
  // moved past it.
  ver: number
  method?: SignInMethod
  // Read-only: set by setIssuedAt() on sign and surfaced on verify. Used to require a
  // freshly-minted session for actions that create a credential without proving one
  // (see server/api/account/password.post.ts). Never pass it to createSession.
  iat?: number
  // Unix seconds of the sign-in itself. Renewal re-issues the token (new iat) but carries this
  // over, so a renewed cookie never reads as a fresh sign-in. Absent until the first renewal: use iat.
  signedInAt?: number
}

const encoder = new TextEncoder()

// Every token this app signs names what it is for, so one kind can never be replayed as another
// if a second kind (an unsubscribe link, an invite) is ever signed with the same secret.
const SESSION_AUDIENCE = 'session'

function getSecret(secret: string): Uint8Array {
  return encoder.encode(secret)
}

export async function createSession(
  payload: SessionPayload,
  secret: string,
  maxAgeSeconds: number,
): Promise<string> {
  const { sub, iat: _iat, ...rest } = payload
  const signedInAt = rest.signedInAt ?? Math.floor(Date.now() / 1000)
  return new SignJWT({ ...rest, signedInAt, sub: String(sub) })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(getSecret(secret))
}

export async function verifySession(
  token: string,
  secret: string,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(secret), { algorithms: ['HS256'], audience: SESSION_AUDIENCE })
    const raw = payload as unknown as Omit<SessionPayload, 'sub' | 'ver'> & { sub: string; ver?: number }
    return { ...raw, sub: Number(raw.sub), ver: Number(raw.ver ?? 0) }
  } catch {
    return null
  }
}

// How recently someone must have signed in to create or replace a password without proving the
// old one. Without it, a cookie stolen weeks ago could mint a permanent credential.
const RECENT_SIGN_IN_MS = 15 * 60 * 1000

export function signedInRecently(session: SessionPayload): boolean {
  const signedInAtMs = (session.signedInAt ?? session.iat ?? 0) * 1000
  return Date.now() - signedInAtMs <= RECENT_SIGN_IN_MS
}

// Rolling login: the cookie lives sessionMaxAge (7 days) and is re-issued once it is this old,
// so it expires 7 days after the last visit rather than after the sign-in.
export const SESSION_RENEW_AFTER_SECONDS = 60 * 60 * 24 * 3

export function sessionRenewalDue(iat: number | undefined, nowSeconds: number): boolean {
  return iat === undefined || nowSeconds - iat >= SESSION_RENEW_AFTER_SECONDS
}

// `role` is the stored role from the users row, never the token's copy.
export async function renewSession(event: H3Event, payload: SessionPayload, role: UserRole): Promise<void> {
  const { sessionSecret, sessionCookieName, sessionMaxAge } = useRuntimeConfig(event)
  const { iat, ...rest } = payload
  const token = await createSession(
    { ...rest, role, signedInAt: payload.signedInAt ?? iat },
    sessionSecret,
    sessionMaxAge as number,
  )
  setSessionCookie(event, sessionCookieName, token, sessionMaxAge as number)
}

export function getSessionCookie(event: H3Event, cookieName: string): string | null {
  return getCookie(event, cookieName) ?? null
}

// Non-httpOnly indicator cookie so client-side middleware can detect auth state
// without reading the httpOnly session token.
const AUTH_INDICATOR_COOKIE = 'app_authed'

export function setSessionCookie(
  event: H3Event,
  cookieName: string,
  token: string,
  maxAgeSeconds: number,
) {
  setCookie(event, cookieName, token, {
    httpOnly: true,
    secure: secureCookie(event),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  })
  setCookie(event, AUTH_INDICATOR_COOKIE, '1', {
    httpOnly: false,
    secure: secureCookie(event),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  })
}

export function clearSessionCookie(event: H3Event, cookieName: string) {
  deleteCookie(event, cookieName, { path: '/' })
  deleteCookie(event, AUTH_INDICATOR_COOKIE, { path: '/' })
}
