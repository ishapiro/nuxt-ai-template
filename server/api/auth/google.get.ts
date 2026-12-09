import { getRequestURL } from 'h3'
import { getAppOrigin, getOAuthRedirectUri } from '~/server/utils/oauth-redirect'
import { issueOAuthState } from '~/server/utils/oauth-state'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const clientId = config.googleClientId
  if (!clientId) {
    throw createError({ statusCode: 500, message: 'Google OAuth not configured' })
  }

  const requestUrl = getRequestURL(event)
  const redirectUri = getOAuthRedirectUri(event)

  // The state cookie is host-only, so the flow has to start on the host Google will send the
  // browser back to. They differ only when NUXT_OAUTH_REDIRECT_ORIGIN points somewhere else
  // (local dev behind a tunnel); restart there rather than issue a cookie the callback can
  // never see.
  const callbackOrigin = new URL(getAppOrigin(event))
  if (callbackOrigin.hostname !== requestUrl.hostname) {
    return sendRedirect(event, `${callbackOrigin.origin}${requestUrl.pathname}${requestUrl.search}`)
  }

  console.log(
    '[auth/google] OAuth init',
    'origin=', requestUrl.origin,
    'redirectUri=', redirectUri,
  )

  const query = getQuery(event)
  const hint = query.hint as string | undefined

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', issueOAuthState(event, query.redirect))
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  if (hint) url.searchParams.set('login_hint', hint)

  return sendRedirect(event, url.toString())
})
