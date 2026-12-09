import { BODY_LIMIT_EXEMPT_PREFIXES, MAX_BODY_BYTES, bodyLimitFor } from '~/server/utils/body-limits'

describe('body limit', () => {
  it('caps every public API body at 64 KB', () => {
    expect(MAX_BODY_BYTES).toBe(64 * 1024)
    expect(bodyLimitFor('POST', '/api/auth/email/request')).toBe(MAX_BODY_BYTES)
    expect(bodyLimitFor('PATCH', '/api/account')).toBe(MAX_BODY_BYTES)
  })

  it('ignores exempt prefixes and non-API paths', () => {
    for (const prefix of BODY_LIMIT_EXEMPT_PREFIXES) expect(bodyLimitFor('POST', `${prefix}anything`)).toBeNull()
    expect(bodyLimitFor('POST', '/login')).toBeNull()
  })
})
