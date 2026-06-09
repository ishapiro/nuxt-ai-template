import type { H3Event } from 'h3'
import { getRequestURL } from 'h3'

// Returns the app's base origin, preferring NUXT_OAUTH_REDIRECT_ORIGIN when set.
// Use that env var in local dev if Google rejects the callback URL derived from the
// request host (e.g. when running behind a Cloudflare Tunnel).
export function getAppOrigin(event: H3Event): string {
  const config = useRuntimeConfig(event)
  const override = (config as { oauthRedirectOrigin?: string }).oauthRedirectOrigin
  if (override && override.trim().length > 0) {
    return override.replace(/\/$/, '')
  }
  return getRequestURL(event).origin
}

export function getOAuthRedirectUri(event: H3Event, callbackPath = '/api/auth/callback'): string {
  return getAppOrigin(event) + callbackPath
}
