import { eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { emailDomains } from '~/server/utils/db/schema'
import { useDb } from '~/server/utils/db'
import { isLocalEnv } from '~/utils/app-env'

// Whether Google hosts the mail for an address, used by the login form to steer those
// users to the one-tap Google button instead of an emailed code. gmail.com is obvious;
// Workspace custom domains are only visible in DNS, so they need an MX lookup — done over
// DNS-over-HTTPS (Workers have no resolver) and cached in email_domains, since the answer
// is stable for months and the login path shouldn't depend on a live external call.

const DOH_URL = 'https://cloudflare-dns.com/dns-query'
const DOH_TIMEOUT_MS = 2500
const RECHECK_MS = 30 * 24 * 60 * 60 * 1000
const GOOGLE_MX_SUFFIXES = ['google.com', 'googlemail.com'] as const
const KNOWN_GOOGLE = new Set(['gmail.com', 'googlemail.com'])

interface DohAnswer {
  name?: unknown
  type?: unknown
  data?: unknown
}

interface DohResponse {
  Status?: unknown
  Answer?: unknown
}

// Not exported: server/utils exports are auto-imported, and two modules exporting the same name
// make one silently shadow the other.
function domainOf(email: string): string {
  const at = email.trim().toLowerCase().lastIndexOf('@')
  if (at < 0) return ''
  return email.trim().toLowerCase().slice(at + 1)
}

// A plus-addressed mailbox (me+tag@gmail.com) is deliverable but is not a Google *account*,
// so sending it to Google OAuth would sign the user in as the base address instead — and it
// would make plus-addressed test accounts impossible to create. These always take the
// emailed-code path.
function isPlusAddressed(email: string): boolean {
  const at = email.trim().lastIndexOf('@')
  const localPart = at < 0 ? email.trim() : email.trim().slice(0, at)
  return localPart.includes('+')
}

function isGoogleMxTarget(data: string): boolean {
  const target = (data.trim().split(/\s+/).pop() ?? '').replace(/\.$/, '').toLowerCase()
  if (!target) return false
  return GOOGLE_MX_SUFFIXES.some((suffix) => target === suffix || target.endsWith(`.${suffix}`))
}

async function lookupMx(domain: string): Promise<boolean> {
  const res = await fetch(`${DOH_URL}?name=${encodeURIComponent(domain)}&type=MX`, {
    headers: { accept: 'application/dns-json' },
    signal: AbortSignal.timeout(DOH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`DoH ${res.status}`)

  const body = await res.json() as DohResponse
  if (body.Status !== 0) throw new Error(`DoH status ${String(body.Status)}`)
  if (!Array.isArray(body.Answer) || body.Answer.length === 0) throw new Error('DoH no answer')

  return (body.Answer as DohAnswer[]).some((a) => typeof a.data === 'string' && isGoogleMxTarget(a.data))
}

export async function isGoogleHostedEmail(event: H3Event, email: string): Promise<boolean> {
  const domain = domainOf(email)
  if (!domain) return false
  if (isPlusAddressed(email)) return false
  if (KNOWN_GOOGLE.has(domain)) return true

  // Tests use example.test addresses; .gtest stands in for a Google Workspace domain so the
  // Google branch is testable without DNS.
  if (isLocalEnv(useRuntimeConfig(event).appEnv)) {
    if (domain.endsWith('.test')) return false
    if (domain.endsWith('.gtest')) return true
  }

  const db = useDb(event)
  const [cached] = await db
    .select({ isGoogle: emailDomains.isGoogle, checkedAt: emailDomains.checkedAt })
    .from(emailDomains)
    .where(eq(emailDomains.domain, domain))
    .limit(1)
  if (cached && Date.now() - cached.checkedAt.getTime() < RECHECK_MS) return cached.isGoogle

  let isGoogle: boolean
  try {
    isGoogle = await lookupMx(domain)
  } catch (err: unknown) {
    // Fail open to the emailed-code path: it always works, whereas a wrong "Google-hosted"
    // during a DNS blip would strand a user who has no Google account at that address. Not
    // cached, so a transient outage isn't pinned for the recheck window.
    console.warn('[email-domain] MX lookup failed', domain, err instanceof Error ? err.message : err)
    return false
  }

  const now = new Date()
  await db
    .insert(emailDomains)
    .values({ domain, isGoogle, checkedAt: now })
    .onConflictDoUpdate({ target: emailDomains.domain, set: { isGoogle, checkedAt: now } })

  return isGoogle
}
