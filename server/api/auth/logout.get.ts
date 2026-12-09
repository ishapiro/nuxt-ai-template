import { clearSessionCookie } from '~/server/utils/session'
import { isCrossSiteRequest } from '~/utils/cross-site-request'

// A GET, because the sign-out control is a plain link. That also makes it reachable from an
// image tag on any other site, so a request another site's page sent is ignored rather than
// signing the visitor out.
export default defineEventHandler((event) => {
  const crossSite = isCrossSiteRequest({
    secFetchSite: getRequestHeader(event, 'sec-fetch-site'),
    origin: getRequestHeader(event, 'origin'),
    host: getRequestHeader(event, 'host'),
  })
  if (!crossSite) {
    const config = useRuntimeConfig(event)
    clearSessionCookie(event, config.sessionCookieName)
  }
  return sendRedirect(event, '/')
})
