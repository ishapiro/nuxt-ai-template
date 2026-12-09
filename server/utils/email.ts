import type { H3Event } from 'h3'
import { isLocalEnv } from '~/utils/app-env'
import { logError } from '~/server/utils/error-log'

// The ONLY place that sends mail (ESLint enforces it). Mail leaves through Cloudflare Email
// Sending's `send_email` binding (wrangler.toml [[send_email]] name = "EMAIL"), so there is no
// third-party provider and no API key: the binding is authorized by the Worker's own account.
// The From domain must be onboarded to Email Sending (README → Email backend).
//
// Under `wrangler dev` the binding is simulated: Wrangler logs the message and saves its text
// and HTML to local files instead of delivering it. NUXT_EMAIL_MOCK=true skips the binding
// altogether (no [[send_email]] needed) and logs the message here — honoured on a developer
// machine only, so a stray value on a deployed Worker can never silently drop real mail.

export interface OutgoingEmail {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

interface EmailAddress {
  email: string
  name: string
}

// The structured-message shape of the binding's send() (Cloudflare docs → Email Service →
// Workers API). Declared here because the binding's ambient types come from `wrangler types`.
interface SendEmailBinding {
  send(message: {
    to: string | EmailAddress | (string | EmailAddress)[]
    from: string | EmailAddress
    subject: string
    html?: string
    text?: string
    replyTo?: string | EmailAddress
  }): Promise<{ messageId: string }>
}

export interface SendResult {
  messageId: string | null
  mocked: boolean
}

export function emailFromAddress(event: H3Event): string {
  const { emailFrom } = useRuntimeConfig(event)
  if (!emailFrom) {
    throw createError({ statusCode: 500, message: 'Email is not configured — set NUXT_EMAIL_FROM (README → Email backend).' })
  }
  return emailFrom
}

export async function sendEmail(event: H3Event, message: OutgoingEmail): Promise<SendResult> {
  const { emailMock, appEnv, public: { appName } } = useRuntimeConfig(event)

  if (emailMock && isLocalEnv(appEnv)) {
    console.info(`[email:mock] to=${message.to} subject=${JSON.stringify(message.subject)}\n${message.text}`)
    return { messageId: null, mocked: true }
  }

  const binding = event.context.cloudflare?.env?.EMAIL as SendEmailBinding | undefined
  if (!binding) {
    throw createError({ statusCode: 500, message: 'Email binding EMAIL is not configured — add [[send_email]] to wrangler.toml (README → Email backend).' })
  }

  try {
    const result = await binding.send({
      to: message.to,
      from: { email: emailFromAddress(event), name: String(appName) },
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
    })
    return { messageId: result.messageId, mocked: false }
  } catch (err: unknown) {
    // Binding errors carry a `code` (E_SENDER_DOMAIN_NOT_AVAILABLE, E_RATE_LIMIT_EXCEEDED, …).
    // The person waiting for a code gets a plain message; the code goes to the logs.
    const code = (err as { code?: unknown } | null)?.code
    console.error('[email] send failed', code ?? '', err instanceof Error ? err.message : err)
    // Its own source so the admin Error log's Email tab shows it, with the binding's code. The
    // recipient's domain only: the full address doesn't belong in a table admins browse.
    await logError(event, {
      source: 'email',
      message: `Send failed${typeof code === 'string' ? ` (${code})` : ''}`,
      detail: { toDomain: message.to.split('@')[1] ?? null, subject: message.subject },
      error: err,
    })
    const status = code === 'E_RATE_LIMIT_EXCEEDED' || code === 'E_DAILY_LIMIT_EXCEEDED' ? 429 : 502
    throw createError({ statusCode: status, message: 'We could not send the email just now. Please try again in a few minutes.', cause: err })
  }
}
