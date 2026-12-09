import { isCrossSiteRequest } from '~/utils/cross-site-request'

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

// Provider callbacks are posted by servers on other sites and authenticate by signature, not
// by cookie, so the same-origin rule does not apply to them. Put any such routes under
// /api/webhooks/ and verify their signature in the handler.
const EXEMPT_PREFIXES = ['/api/webhooks/']

// Refuses a state-changing API request sent from another site's page (see isCrossSiteRequest).
// The session cookie is SameSite=Lax, which already stops most of these — but not from other
// subdomains of your domain, which Lax counts as the same site.
export default defineEventHandler((event) => {
  if (!UNSAFE_METHODS.has(event.method)) return
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/') || EXEMPT_PREFIXES.some((prefix) => path.startsWith(prefix))) return

  if (isCrossSiteRequest({
    secFetchSite: getRequestHeader(event, 'sec-fetch-site'),
    origin: getRequestHeader(event, 'origin'),
    host: getRequestHeader(event, 'host'),
  })) {
    throw createError({ statusCode: 403, message: 'Cross-site request refused' })
  }
})
