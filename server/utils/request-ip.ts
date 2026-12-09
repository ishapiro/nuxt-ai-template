import type { H3Event } from 'h3'
import { ipBucket } from '~/utils/ip-bucket'

const LOOPBACK = new Set(['::1', '127.0.0.1', '::ffff:127.0.0.1'])

// The caller's address for abuse throttling. In production Cloudflare always sets
// cf-connecting-ip to the real client, so it wins outright. It only resolves to loopback
// under `wrangler dev`, where every request appears to come from the same machine — that
// address identifies nobody, so it is treated as unknown (and x-forwarded-for, which a
// local caller can set, becomes the usable signal).
//
// An IPv6 caller comes back as its /64 prefix ("2001:db8:1:2::/64"), not the full address —
// see ipBucket. Every per-IP limit in the app keys on this value, so they all count the
// subscriber rather than one of its 2^64 addresses.
export function getClientIp(event: H3Event): string | null {
  const cf = getRequestHeader(event, 'cf-connecting-ip')?.trim()
  if (cf && !LOOPBACK.has(cf)) return ipBucket(cf)

  const forwarded = getRequestHeader(event, 'x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded && !LOOPBACK.has(forwarded)) return ipBucket(forwarded)

  return null
}
