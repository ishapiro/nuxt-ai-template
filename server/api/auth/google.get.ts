import { getRequestURL } from 'h3'
import { getOAuthRedirectUri } from '~/server/utils/oauth-redirect'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const clientId = config.googleClientId
  if (!clientId) {
    throw createError({ statusCode: 500, message: 'Google OAuth not configured' })
  }

  const requestUrl = getRequestURL(event)
  const redirectUri = getOAuthRedirectUri(event)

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
  url.searchParams.set('state', crypto.randomUUID())
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  if (hint) url.searchParams.set('login_hint', hint)

  return sendRedirect(event, url.toString())
})
