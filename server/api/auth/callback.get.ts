import { eq } from 'drizzle-orm'
import { isUniqueViolation } from '~/server/utils/db-errors'
import { users, type UserRole } from '~/server/utils/db/schema'
import { createSession, setSessionCookie } from '~/server/utils/session'
import { findUserByEmail } from '~/server/utils/user-lookup'
import { getOAuthRedirectUri } from '~/server/utils/oauth-redirect'
import { consumeOAuthState } from '~/server/utils/oauth-state'

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo'

interface GoogleProfile {
  sub?: string
  id?: string
  email?: string
  name?: string
  verified_email?: boolean
  email_verified?: boolean
}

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

  // Before the code is exchanged: a callback this browser did not start must not sign it in.
  const returnPath = consumeOAuthState(event, query.state)
  if (!returnPath) {
    return sendRedirect(event, '/login?error=state_mismatch')
  }

  const redirectUri = getOAuthRedirectUri(event)

  let tokenRes: { access_token: string }
  try {
    // Request type pinned to `string`: these are external Google endpoints, never internal
    // routes, so matching them against Nitro's route union is useless and can trip TS2589.
    tokenRes = await $fetch<{ access_token: string }, string>(GOOGLE_TOKEN_URL, {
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
    console.error('[auth/callback] Token exchange failed', 'redirectUri=', redirectUri, err?.message)
    return sendRedirect(event, '/login?error=token_exchange_failed')
  }

  let googleUser: GoogleProfile
  try {
    googleUser = await $fetch<GoogleProfile, string>(
      GOOGLE_USERINFO_URL,
      { headers: { Authorization: `Bearer ${tokenRes.access_token}` } },
    )
  } catch (e) {
    console.error('[auth/callback] Userinfo fetch failed', e)
    return sendRedirect(event, '/login?error=userinfo_failed')
  }

  const googleSub = googleUser.sub ?? googleUser.id ?? ''
  // Lowercased on the way in: users.email is the identity key, and Google returns the case the
  // user typed at signup.
  const email = (googleUser.email ?? '').trim().toLowerCase()
  const name = googleUser.name ?? null

  if (!googleSub || !email) {
    return sendRedirect(event, '/login?error=missing_profile')
  }

  // The email is used below to adopt an existing account that has no Google identity yet (an
  // email-code signup, an admin-added user). That is only safe if Google vouches for the
  // address. Refused only when Google says outright that it is unverified — the two userinfo
  // versions name the field differently, and a missing flag must not lock people out.
  if (googleUser.verified_email === false || googleUser.email_verified === false) {
    return sendRedirect(event, '/login?error=email_unverified')
  }

  const db = useDb(event)
  const now = new Date()

  const [existing] = await db
    .select({ id: users.id, role: users.role, deletedAt: users.deletedAt, disabledAt: users.disabledAt, sessionVersion: users.sessionVersion })
    .from(users)
    .where(eq(users.googleSub, googleSub))
    .limit(1)

  let account: { id: number; role: UserRole; sessionVersion: number }

  if (existing) {
    if (existing.deletedAt || existing.disabledAt) {
      return sendRedirect(event, '/login?error=account_disabled')
    }
    account = existing
    await db.update(users).set({ lastLoginAt: now }).where(eq(users.id, existing.id))
  } else {
    // A row that already exists without a Google identity carries a 'pending:<uuid>'
    // googleSub, replaced here, so the account is adopted rather than duplicated.
    const invited = await findUserByEmail(db, email)
    if (invited) {
      if (invited.deletedAt || invited.disabledAt) {
        return sendRedirect(event, '/login?error=account_disabled')
      }
      // Only a placeholder is replaced. A row already tied to a different Google account means the
      // address changed hands (a recycled Workspace mailbox), and the new holder must not inherit it.
      if (!invited.googleSub.startsWith('pending:')) {
        return sendRedirect(event, '/login?error=google_account_changed')
      }
      account = invited
      await db.update(users).set({ googleSub, name: invited.name ?? name, lastLoginAt: now }).where(eq(users.id, invited.id))
    } else {
      try {
        const [inserted] = await db
          .insert(users)
          .values({ email, name, googleSub, role: 'user', createdAt: now, lastLoginAt: now })
          .returning({ id: users.id, role: users.role, sessionVersion: users.sessionVersion })
        if (!inserted) throw createError({ statusCode: 500, message: 'Failed to create user' })
        account = inserted
      } catch (err) {
        if (!isUniqueViolation(err)) throw err
        // The same identity signed in twice at once (two tabs, a double redirect) and the other
        // request created the row first. UNIQUE kept it to one account; take that one rather
        // than failing this request.
        const [raced] = await db
          .select({ id: users.id, role: users.role, sessionVersion: users.sessionVersion })
          .from(users)
          .where(eq(users.googleSub, googleSub))
          .limit(1)
        const won = raced ?? await findUserByEmail(db, email)
        if (!won) throw err
        account = won
      }
    }
  }

  const token = await createSession(
    { sub: account.id, email, name, role: account.role, ver: account.sessionVersion, method: 'google' },
    sessionSecret,
    sessionMaxAge as number,
  )
  setSessionCookie(event, sessionCookieName, token, sessionMaxAge as number)

  return sendRedirect(event, returnPath)
})
