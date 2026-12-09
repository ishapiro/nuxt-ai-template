import { isGoogleHostedEmail } from '~/server/utils/email-domain'
import { requestEmailCode } from '~/server/utils/email-verification'
import { assertProbesAllowed, pruneSignInLedgers, recordPasswordEvent } from '~/server/utils/password-events'
import { findUserCredentialByEmail } from '~/server/utils/user-lookup'
import { usableEmail } from '~/utils/email-address'
import { internalPathOr } from '~/utils/internal-path'

// Step one of email sign-in: decide what the caller should be shown next — Google, a
// password prompt, or an emailed code. All of that policy lives here so there is one place to
// reason about it.
//
// This DOES disclose whether an address has an account with a password, which is the price
// of not asking every visitor for a credential most of them don't have. Bulk enumeration is
// bounded by the per-IP probe limit rather than by hiding the signal.
export default defineEventHandler(async (event) => {
  const body = await readBody<{ email?: unknown; force?: unknown; redirect?: unknown } | null>(event)

  const email = usableEmail(body?.email)
  if (!email) {
    throw createError({ statusCode: 422, data: { errors: { email: 'Enter a valid email address' } } })
  }

  // Validated before it is embedded in authUrl, so this endpoint can't be turned into an
  // open redirect through /api/auth/google.
  const redirect = internalPathOr(body?.redirect)
  const authUrl = `/api/auth/google?hint=${encodeURIComponent(email)}&redirect=${encodeURIComponent(redirect)}`

  const db = useDb(event)

  // Checked before any branching, so the limit is uniform and a 429 doesn't itself hint at
  // which branch the caller would have got.
  await assertProbesAllowed(event, db)

  const existing = await findUserCredentialByEmail(db, email)

  // Recorded for every call, whatever the outcome, so the ledger carries no record of which
  // branch was taken — it exists to count lookups, not to profile them.
  await recordPasswordEvent(event, db, { email, kind: 'probe', userId: existing?.id ?? null })

  // force means "just mail me a code, whatever else you were going to suggest" — it is what
  // both escape hatches and the resend button send.
  //
  // Google is only offered when it is configured, so a fresh clone with no OAuth client still
  // signs everyone in by code.
  const { googleClientId } = useRuntimeConfig(event)
  if (!body?.force && googleClientId && await isGoogleHostedEmail(event, email)) {
    return { mode: 'google' as const, authUrl }
  }

  // Nothing is mailed here: the account already holds a credential the caller can use.
  if (!body?.force && existing?.passwordHash) {
    return { mode: 'password' as const }
  }

  const result = await requestEmailCode(event, email, 'login')
  // This route writes a ledger row on every call, so it is also where old rows are cleared.
  await pruneSignInLedgers(event)
  setResponseStatus(event, 201)
  return { mode: 'code' as const, ...result }
})
