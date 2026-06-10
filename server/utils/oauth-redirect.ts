import type { H3Event } from 'h3'
import { getRequestURL } from 'h3'

// Returns the app's base origin, preferring NUXT_OAUTH_REDIRECT_ORIGIN when set.
//
// Required whenever wrangler.toml's [[routes]] uses custom_domain = true: Cloudflare
// then resolves getRequestURL(event).origin incorrectly — to the production custom
// domain even on localhost, and with http:// instead of https:// in production —
// which breaks the Google OAuth redirect_uri. Set NUXT_OAUTH_REDIRECT_ORIGIN in
// .dev.vars (local) and in wrangler.toml's [vars] block (production) to override it.
//
// Also useful for other cases where the derived origin is wrong, e.g. running
// behind a Cloudflare Tunnel.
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
