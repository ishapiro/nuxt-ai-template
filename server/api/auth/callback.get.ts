import { eq } from 'drizzle-orm'
import { getRequestURL } from 'h3'
import { users } from '~/server/utils/db/schema'
import { createSession, setSessionCookie } from '~/server/utils/session'
import { getOAuthRedirectUri } from '~/server/utils/oauth-redirect'

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const { googleClientId, googleClientSecret, sessionSecret, sessionCookieName, sessionMaxAge } = config

  if (!googleClientId || !googleClientSecret || !sessionSecret) {
    throw createError({ statusCode: 500, message: 'Auth not configured' })
  }

  const query = getQuery(event)
  const code = query.code as string
  const oauthError = query.error as string | undefined

  if (oauthError) {
    return sendRedirect(event, '/login?error=' + encodeURIComponent(oauthError))
  }
  if (!code) {
    return sendRedirect(event, '/login?error=no_code')
  }

  const redirectUri = getOAuthRedirectUri(event)

  console.log('[auth/callback] Token exchange', 'redirectUri=', redirectUri)

  // Exchange authorization code for access token
  let tokenRes: { access_token: string }
  try {
    tokenRes = await $fetch<{ access_token: string }>(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: googleClientId,
        client_secret: googleClientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })
  } catch (e) {
    const err = e as { message?: string }
    console.error('[auth/callback] Token exchange failed', err?.message)
    return sendRedirect(event, '/login?error=token_exchange_failed')
  }

  // Fetch the user's Google profile
  let googleUser: { sub?: string; id?: string; email?: string; name?: string }
  try {
    googleUser = await $fetch(GOOGLE_USERINFO_URL as string, {
      headers: { Authorization: `Bearer ${tokenRes.access_token}` },
    }) as { sub?: string; id?: string; email?: string; name?: string }
  } catch (e) {
    console.error('[auth/callback] Userinfo fetch failed', e)
    return sendRedirect(event, '/login?error=userinfo_failed')
  }

  const googleSub = googleUser.sub ?? googleUser.id ?? ''
  const email = googleUser.email ?? ''
  const name = googleUser.name ?? null

  if (!googleSub || !email) {
    return sendRedirect(event, '/login?error=missing_profile')
  }

  // Upsert user in D1
  const db = useDb(event)
  const now = new Date()

  const existingRows = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.googleSub, googleSub))
    .limit(1)

  let userId: number
  let role: 'admin' | 'user'

  if (existingRows.length > 0) {
    const existing = existingRows[0]
    userId = existing.id
    role = existing.role
    await db.update(users).set({ lastLoginAt: now }).where(eq(users.id, userId))
  } else {
    const inserted = await db
      .insert(users)
      .values({ email, name, googleSub, role: 'user', createdAt: now, lastLoginAt: now })
      .returning({ id: users.id, role: users.role })
    userId = inserted[0].id
    role = inserted[0].role
  }

  // Create session JWT and set cookies
  const token = await createSession(
    { sub: userId, email, name, role },
    sessionSecret,
    sessionMaxAge as number,
  )
  setSessionCookie(event, sessionCookieName, token, sessionMaxAge as number)

  // Redirect to the original destination or home
  const redirect = (getQuery(event).redirect as string) ?? '/'
  return sendRedirect(event, redirect.startsWith('/') ? redirect : '/')
})
