import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { emailVerifications } from '~/server/utils/db/schema'
import { useDb, type Db } from '~/server/utils/db'
import { sendEmail } from '~/server/utils/email'
import { escapeHtml, renderTransactionalEmail } from '~/server/utils/email-layout'
import { getClientIp } from '~/server/utils/request-ip'
import { isLocalEnv } from '~/utils/app-env'

// One-time email codes: the proof that whoever is signing in can read mail at the address.
// Add a purpose (and its wording) when another form needs the same proof.
export type VerificationPurpose = 'login'

const CODE_TTL_MS = 15 * 60 * 1000
const RATE_WINDOW_MS = 60 * 60 * 1000
// Guessing stays out of reach at these: each code allows 5 tries at a 6-character code.
// Too low turns real people away (a code lost to spam plus a retry, a household behind one IP).
const MAX_PER_EMAIL_PER_HOUR = 10
const MAX_PER_IP_PER_HOUR = 30
// Both limits above are per address and per IP, so a caller rotating both could make this
// endpoint mail thousands of strangers — enough bounces and complaints to get the sending
// domain suspended, which would stop sign-in codes for everyone. This caps the whole site.
const MAX_SITE_PER_HOUR = 500
const MAX_ATTEMPTS = 5

// Ambiguous glyphs are omitted (no 0/O, no 1/I/L) because these are retyped by hand from
// another device. Codes are compared case-insensitively via normalizeCode.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const CODE_LENGTH = 6

function generateCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

// Both sides of the hash comparison run through this, so a code typed in lower case (or
// autocorrected with a stray space) still matches the one that was mailed.
function normalizeCode(code: string): string {
  return code.trim().toUpperCase()
}

// Single-round SHA-256: right for a short-lived, rate-limited, high-entropy code. NEVER for a
// password (server/utils/password.ts).
export async function hashCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function codeLimitError(limit: 'address' | 'ip' | 'site', retryAfterSeconds: number) {
  const minutes = Math.ceil(retryAfterSeconds / 60)
  const wait = `${minutes} minute${minutes === 1 ? '' : 's'}`
  const message = limit === 'address'
    ? `Too many codes requested for this address. Please try again in ${wait}.`
    : limit === 'ip'
      ? `Too many codes requested from your network. Please try again in ${wait}.`
      : `We are sending too many codes right now. Please try again in ${wait}.`
  return createError({ statusCode: 429, message, data: { code: 'email_code_rate_limited', limit, retryAfterSeconds } })
}

export interface RequestCodeResult {
  // Only on a developer machine: lets the flow be exercised (and tested) without reading mail.
  devCode?: string
}

export async function requestEmailCode(event: H3Event, email: string, purpose: VerificationPurpose): Promise<RequestCodeResult> {
  const db = useDb(event)
  const address = email.trim().toLowerCase()
  const ip = getClientIp(event)
  const since = new Date(Date.now() - RATE_WINDOW_MS)

  const countSince = async (where: ReturnType<typeof and> | undefined): Promise<number> => {
    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(emailVerifications)
      .where(and(gt(emailVerifications.createdAt, since), where))
    return Number(row?.count ?? 0)
  }

  // The window rolls, so the caller may ask again once enough of its oldest codes age out.
  const retryAfterSeconds = async (where: ReturnType<typeof and> | undefined, count: number, max: number): Promise<number> => {
    const [row] = await db
      .select({ createdAt: emailVerifications.createdAt })
      .from(emailVerifications)
      .where(and(gt(emailVerifications.createdAt, since), where))
      .orderBy(emailVerifications.createdAt)
      .limit(1)
      .offset(count - max)
    const freesAt = (row?.createdAt.getTime() ?? Date.now()) + RATE_WINDOW_MS
    return Math.max(1, Math.ceil((freesAt - Date.now()) / 1000))
  }

  const limits: { limit: 'address' | 'ip' | 'site'; where: ReturnType<typeof and> | undefined; max: number }[] = [
    { limit: 'address', where: eq(emailVerifications.email, address), max: MAX_PER_EMAIL_PER_HOUR },
    ...(ip ? [{ limit: 'ip' as const, where: eq(emailVerifications.ipAddress, ip), max: MAX_PER_IP_PER_HOUR }] : []),
    { limit: 'site', where: undefined, max: MAX_SITE_PER_HOUR },
  ]
  for (const { limit, where, max } of limits) {
    const count = await countSince(where)
    if (count >= max) throw codeLimitError(limit, await retryAfterSeconds(where, count, max))
  }

  const code = generateCode()
  const now = new Date()
  await db.insert(emailVerifications).values({
    email: address,
    purpose,
    codeHash: await hashCode(normalizeCode(code)),
    expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    ipAddress: ip,
    createdAt: now,
  })

  const { appEnv, public: { appName } } = useRuntimeConfig(event)
  const name = String(appName)
  const intro = `You asked to sign in to ${name} with this email address. Type this code on the sign-in page to finish signing in.`
  const footer = 'The code works for the next 15 minutes. Capital or small letters both work. If you didn\'t try to sign in, you can delete this email — nobody can get into your account without this code.'
  const { html, text } = renderTransactionalEmail({
    appName: name,
    heading: 'Here is your sign-in code',
    bodyHtml:
      `<p style="margin:0;">${escapeHtml(intro)}</p>` +
      `<div style="margin-top:20px;padding:18px 24px;background-color:#eff6ff;border-radius:12px;text-align:center;font-family:Consolas,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#1d4ed8;">${escapeHtml(code)}</div>`,
    text: `${intro}\n\nYour code: ${code}`,
    note: footer,
  })

  await sendEmail(event, { to: address, subject: `Your ${name} sign-in code`, html, text })

  // Anywhere deployed, a code in the response is a login for whoever asked.
  return isLocalEnv(appEnv) ? { devCode: code } : {}
}

// Checks the submitted code and burns it. Call this immediately before the write it
// authorizes — a consumed code can't be reused, so anything that can still fail belongs above
// it, not below.
export async function consumeEmailCode(db: Db, email: string, purpose: VerificationPurpose, code: string): Promise<void> {
  const address = email.trim().toLowerCase()
  const now = new Date()

  const [challenge] = await db
    .select()
    .from(emailVerifications)
    .where(and(
      eq(emailVerifications.email, address),
      eq(emailVerifications.purpose, purpose),
      isNull(emailVerifications.consumedAt),
      gt(emailVerifications.expiresAt, now),
    ))
    // createdAt is stored in whole seconds, so two codes requested inside the same second
    // tie — id breaks it, otherwise the newest code (the one the user is looking at) can
    // lose to the older one and be rejected as wrong.
    .orderBy(desc(emailVerifications.createdAt), desc(emailVerifications.id))
    .limit(1)

  if (!challenge) {
    throw createError({ statusCode: 400, message: 'No active code for that address. Request a new one.' })
  }
  // Spent before the compare, in one conditional UPDATE: a read-then-write counter lets
  // parallel guesses all start from the same value and slip past the limit together.
  const [spent] = await db.update(emailVerifications)
    .set({ attempts: sql`${emailVerifications.attempts} + 1` })
    .where(and(eq(emailVerifications.id, challenge.id), lt(emailVerifications.attempts, MAX_ATTEMPTS)))
    .returning({ id: emailVerifications.id })
  if (!spent) {
    throw createError({ statusCode: 429, message: 'Too many incorrect attempts. Request a new code.' })
  }
  if (challenge.codeHash !== await hashCode(normalizeCode(code))) {
    throw createError({ statusCode: 401, data: { errors: { code: 'That code isn\'t right. Please check the email and try again.' } } })
  }

  const [burned] = await db.update(emailVerifications)
    .set({ consumedAt: now })
    .where(and(eq(emailVerifications.id, challenge.id), isNull(emailVerifications.consumedAt)))
    .returning({ id: emailVerifications.id })
  if (!burned) {
    throw createError({ statusCode: 400, message: 'No active code for that address. Request a new one.' })
  }
}
