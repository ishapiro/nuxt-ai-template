import { internalPathOr } from '~/utils/internal-path'

// The value of the OAuth `state` parameter: a random nonce plus the path to return to after
// sign-in. server/utils/oauth-state.ts binds it to the browser with a cookie.
export function encodeOAuthState(nonce: string, returnPath: string): string {
  return `${nonce}.${encodeURIComponent(returnPath)}`
}

// Null when the state does not have the shape encodeOAuthState produces. The path is
// re-validated on the way out: the state has been to Google and back through a URL.
export function decodeOAuthState(state: string): { nonce: string; returnPath: string } | null {
  const dot = state.indexOf('.')
  if (dot <= 0) return null
  try {
    return { nonce: state.slice(0, dot), returnPath: internalPathOr(decodeURIComponent(state.slice(dot + 1))) }
  } catch {
    return null
  }
}
