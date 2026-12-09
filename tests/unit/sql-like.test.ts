import { drizzle } from 'drizzle-orm/d1'
import { users } from '~/server/utils/db/schema'
import { D1_LIKE_PATTERN_MAX_BYTES, likeContains, likePattern } from '~/server/utils/sql-like'

// D1 rejects a LIKE pattern over 50 bytes ("LIKE or GLOB pattern too complex") and local
// Miniflare does not, so the only place this can be pinned is on the rendered pattern.
// .toSQL() never touches the client, so a stub D1 binding is enough to render the query.
const db = drizzle({} as Parameters<typeof drizzle>[0])
const bytes = (s: string) => new TextEncoder().encode(s).byteLength

describe('likeContains', () => {
  it('escapes the user\'s own wildcards and declares the escape character', () => {
    const { sql, params } = db.select().from(users).where(likeContains(users.name, 'a_b%c\\d')).toSQL()
    expect(sql).toContain('"users"."name" like ? escape \'\\\'')
    expect(params).toEqual(['%a\\_b\\%c\\\\d%'])
  })

  it('passes a short term through whole', () => {
    expect(likePattern('Everglades')).toBe('%Everglades%')
  })

  it('never renders a pattern over the D1 limit, and keeps the leading characters', () => {
    const pasted = 'One behaviour left as is. A pair flagged while both sides were live stays on the review list.'
    const pattern = likePattern(pasted)
    expect(bytes(pattern)).toBeLessThanOrEqual(D1_LIKE_PATTERN_MAX_BYTES)
    expect(pattern.startsWith('%One behaviour left as is.')).toBe(true)
    expect(pattern.endsWith('%')).toBe(true)
  })

  it('counts bytes, not characters, and never splits a multi-byte character', () => {
    const hebrew = 'מסעדה כשרה בירושלים עם חצר גדולה ומשחקים לילדים' // 2 bytes per letter
    const pattern = likePattern(hebrew)
    expect(bytes(pattern)).toBeLessThanOrEqual(D1_LIKE_PATTERN_MAX_BYTES)
    // A pattern that splits a character would not round-trip through UTF-8 unchanged.
    expect(new TextDecoder().decode(new TextEncoder().encode(pattern))).toBe(pattern)
    expect(hebrew.startsWith(pattern.slice(1, -1))).toBe(true)
  })

  it('never cuts between an escape backslash and the character it escapes', () => {
    // 47 plain bytes leave room for one more byte, not for the two-byte `\%`.
    const pattern = likePattern('a'.repeat(47) + '%zzz')
    expect(pattern).toBe(`%${'a'.repeat(47)}%`)
    expect(bytes(pattern)).toBeLessThanOrEqual(D1_LIKE_PATTERN_MAX_BYTES)
  })
})
