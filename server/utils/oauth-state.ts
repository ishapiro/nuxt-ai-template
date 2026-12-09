import type { H3Event } from 'h3'
import { deleteCookie, getCookie, setCookie } from 'h3'
import { secureCookie } from '~/server/utils/session'
import { internalPathOr } from '~/utils/internal-path'
import { decodeOAuthState, encodeOAuthState } from '~/utils/oauth-state'

// The OAuth `state` parameter, bound to the browser that started the flow.
//
// Without the binding, the callback accepts any authorization code: an attacker starts a
// sign-in with their own Google account, stops before the callback, and gets a victim to open
// the callback URL. The victim is then silently signed in as the attacker, and whatever they
// enter next lands in the attacker's account. The cookie is what proves the browser finishing
// the flow is the one that began it.
//
// The return path rides inside the state so it is covered by the same check, instead of
// arriving as a separate query parameter anyone can append to a callback link.
const STATE_COOKIE = 'app_oauth_state'
const STATE_MAX_AGE_S = 10 * 60
const COOKIE_PATH = '/api/auth'

export function issueOAuthState(event: H3Event, returnPath: unknown): string {
  const state = encodeOAuthState(crypto.randomUUID(), internalPathOr(returnPath))
  setCookie(event, STATE_COOKIE, state, {
    httpOnly: true,
    secure: secureCookie(event),
    // Lax, not Strict: the callback is a top-level navigation arriving FROM Google, and a
    // Strict cookie would be withheld from it.
    sameSite: 'lax',
    path: COOKIE_PATH,
    maxAge: STATE_MAX_AGE_S,
  })
  return state
}

// Returns the return path when the state in the callback URL is the one this browser was
// issued, null otherwise. Single use: the cookie is cleared either way.
export function consumeOAuthState(event: H3Event, stateFromQuery: unknown): string | null {
  const issued = getCookie(event, STATE_COOKIE)
  deleteCookie(event, STATE_COOKIE, { path: COOKIE_PATH })
  if (!issued || typeof stateFromQuery !== 'string' || stateFromQuery !== issued) return null
  return decodeOAuthState(issued)?.returnPath ?? null
}
