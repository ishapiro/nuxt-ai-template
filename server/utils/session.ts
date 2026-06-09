import { deleteCookie, getCookie, getRequestHeader, getRequestURL, setCookie } from 'h3'
import { SignJWT, jwtVerify } from 'jose'
import type { H3Event } from 'h3'

// Safari refuses to store Secure cookies over plain HTTP (even on localhost).
// Check the actual protocol so cookies work in local dev on all browsers.
export function isHttps(event: H3Event): boolean {
  const proto = getRequestHeader(event, 'x-forwarded-proto')
  if (proto) return proto === 'https'
  return getRequestURL(event).protocol === 'https:'
}

export interface SessionPayload {
  sub: number   // user id
  email: string
  name: string | null
  role: 'admin' | 'user'
}

const encoder = new TextEncoder()

function getSecret(secret: string): Uint8Array {
  return encoder.encode(secret)
}

export async function createSession(
  payload: SessionPayload,
  secret: string,
  maxAgeSeconds: number,
): Promise<string> {
  const { sub, ...rest } = payload
  return new SignJWT({ ...rest, sub: String(sub) })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(getSecret(secret))
}

export async function verifySession(
  token: string,
  secret: string,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(secret))
    const raw = payload as unknown as Omit<SessionPayload, 'sub'> & { sub: string }
    return { ...raw, sub: Number(raw.sub) }
  } catch {
    return null
  }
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
    secure: isHttps(event),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  })
  setCookie(event, AUTH_INDICATOR_COOKIE, '1', {
    httpOnly: false,
    secure: isHttps(event),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  })
}

export function clearSessionCookie(event: H3Event, cookieName: string) {
  deleteCookie(event, cookieName, { path: '/' })
  deleteCookie(event, AUTH_INDICATOR_COOKIE, { path: '/' })
}
