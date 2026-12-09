import { normalizePassword } from '~/utils/password-policy'

// Password hashing for Cloudflare Workers.
//
// PBKDF2-HMAC-SHA256 via crypto.subtle: workerd has no Node crypto and no native
// argon2/scrypt, and a WASM scrypt would add hundreds of KB to every isolate cold start.
//
// 100,000 iterations is not a tuning choice — it is the ceiling deployed Cloudflare Workers
// enforce. Anything higher throws "Pbkdf2 failed: iteration counts above 100000 are not
// supported" at runtime. Local Miniflare does NOT enforce this cap, so the test suite
// cannot catch a violation; treat MAX_ITERATIONS as a hard platform limit, not a knob.
//
// That is below the 600k OWASP suggests for PBKDF2-SHA256, and the shortfall is real: it
// makes an offline attack on a leaked hash roughly six times cheaper than the guidance
// assumes. What compensates is online rate limiting (server/api/auth/password/login.post.ts)
// and the 10-character floor with a common-password blocklist. If Workers ever raises the
// cap, raise ITERATIONS — the stored encoding carries its own iteration count, so old
// hashes keep verifying and are re-hashed on the owner's next successful sign-in.
//
// NEVER use hashCode() (server/utils/email-verification.ts) for a password: it is a
// single-round unsalted SHA-256, correct for high-entropy one-time codes and useless here.

const ALGO = 'pbkdf2-sha256'
const VERSION = 1
const MAX_ITERATIONS = 100_000
const ITERATIONS = MAX_ITERATIONS
const SALT_BYTES = 16
const KEY_BITS = 256

interface HashParams {
  algo: string
  version: number
  iterations: number
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

async function derive(plain: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(normalizePassword(plain)),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    KEY_BITS,
  )
  return new Uint8Array(bits)
}

// Self-describing so the parameters can be raised later without a migration:
// pbkdf2-sha256$v=1$i=100000$<salt>$<hash>
function encode(params: HashParams, salt: Uint8Array, hash: Uint8Array): string {
  return `${params.algo}$v=${params.version}$i=${params.iterations}$${toBase64Url(salt)}$${toBase64Url(hash)}`
}

function decode(encoded: string): { params: HashParams; salt: Uint8Array; hash: Uint8Array } | null {
  const parts = encoded.split('$')
  if (parts.length !== 5) return null
  const [algo, versionPart, iterationsPart, saltPart, hashPart] = parts
  if (algo !== ALGO || !versionPart?.startsWith('v=') || !iterationsPart?.startsWith('i=')) return null
  const version = Number(versionPart.slice(2))
  const iterations = Number(iterationsPart.slice(2))
  if (!Number.isInteger(version) || !Number.isInteger(iterations) || iterations < 1) return null
  try {
    return {
      params: { algo, version, iterations },
      salt: fromBase64Url(saltPart ?? ''),
      hash: fromBase64Url(hashPart ?? ''),
    }
  } catch {
    return null
  }
}

function equalsConstantTime(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!
  return diff === 0
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const hash = await derive(plain, salt, ITERATIONS)
  return encode({ algo: ALGO, version: VERSION, iterations: ITERATIONS }, salt, hash)
}

export interface VerifyResult {
  ok: boolean
  // Set only when the stored hash used older parameters. The CALLER writes it back, which
  // keeps this module free of any DB dependency.
  rehashed: string | null
}

export async function verifyPassword(plain: string, encoded: string | null): Promise<VerifyResult> {
  if (!encoded) return { ok: false, rehashed: null }
  const decoded = decode(encoded)
  // A malformed or future-version row must fail closed, never throw — a bad row in the
  // database should not turn the login route into a 500.
  if (!decoded) return { ok: false, rehashed: null }

  // A hash written with more iterations than this platform will compute cannot be checked
  // at all. Refuse it rather than throwing; the owner still has the emailed-code path and
  // can set a fresh password from their account page.
  if (decoded.params.iterations > MAX_ITERATIONS) {
    console.warn('[password] stored hash exceeds the supported iteration count', decoded.params.iterations)
    return { ok: false, rehashed: null }
  }

  let candidate: Uint8Array
  try {
    candidate = await derive(plain, decoded.salt, decoded.params.iterations)
  } catch (err: unknown) {
    console.warn('[password] verify failed', err instanceof Error ? err.message : err)
    return { ok: false, rehashed: null }
  }
  if (!equalsConstantTime(candidate, decoded.hash)) return { ok: false, rehashed: null }

  const stale = decoded.params.version !== VERSION || decoded.params.iterations !== ITERATIONS
  return { ok: true, rehashed: stale ? await hashPassword(plain) : null }
}

// Spends the same CPU as a real verify on the branches where there is no hash to check, so
// response latency doesn't reveal whether an account exists.
export async function burnPasswordTime(): Promise<void> {
  await derive('burn', new Uint8Array(SALT_BYTES), ITERATIONS)
}
