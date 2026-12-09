import { sql, type SQL, type AnyColumn } from 'drizzle-orm'

// D1 caps a LIKE or GLOB pattern at 50 BYTES (developers.cloudflare.com/d1/platform/limits) and
// answers a longer one with "LIKE or GLOB pattern too complex" — a 500 for the whole request.
// Local Miniflare does not enforce it, so a search box that accepts a pasted paragraph passes
// every local test and fails in production. The limit counts the
// two wildcards and every escape backslash, in UTF-8 bytes.
export const D1_LIKE_PATTERN_MAX_BYTES = 50

const utf8 = new TextEncoder()

// A raw `%term%` treats the user's own `%` and `_` as wildcards, so searching for "a_b@x.com"
// also matches "axb@x.com". Escape them and declare the escape character. SQLite LIKE is already
// case-insensitive for ASCII, which is what a name or email search wants.
//
// A term longer than the pattern allows matches on its first characters instead of failing: the
// cut falls on a character boundary (never inside a multi-byte sequence) and never between an
// escape backslash and the character it escapes.
export function likeContains(column: AnyColumn | SQL, term: string): SQL {
  return sql`${column} like ${likePattern(term)} escape '\\'`
}

export function likePattern(term: string): string {
  const budget = D1_LIKE_PATTERN_MAX_BYTES - 2
  let escaped = ''
  let bytes = 0
  for (const ch of term) {
    const piece = /[\\%_]/.test(ch) ? `\\${ch}` : ch
    const size = utf8.encode(piece).byteLength
    if (bytes + size > budget) break
    escaped += piece
    bytes += size
  }
  return `%${escaped}%`
}
