import { internalPathOr, isInternalPath } from '~/utils/internal-path'
import { decodeOAuthState, encodeOAuthState } from '~/utils/oauth-state'

// The post-sign-in redirect target comes from a URL. If any of the rejected forms gets
// through, /login?redirect=… is a link that signs a user in and then hands them to another site.
describe('isInternalPath', () => {
  it.each(['/', '/projects/3', '/admin/users?tab=email&x=1', '/c/ABC123#top'])('accepts %s', (path) => {
    expect(isInternalPath(path)).toBe(true)
  })

  it.each([
    '//evil.com',
    '/\\evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    'projects/3',
    '',
    '/\t/evil.com',
    '/\n/evil.com',
  ])('rejects %j', (path) => {
    expect(isInternalPath(path)).toBe(false)
  })

  it.each([undefined, null, 42, ['/a']])('rejects a non-string: %j', (value) => {
    expect(isInternalPath(value)).toBe(false)
  })

  it('falls back to the given path', () => {
    expect(internalPathOr('//evil.com')).toBe('/')
    expect(internalPathOr('//evil.com', '/account')).toBe('/account')
    expect(internalPathOr('/projects')).toBe('/projects')
  })
})

describe('OAuth state', () => {
  it('round-trips the return path', () => {
    const state = encodeOAuthState('nonce-1', '/projects/3?tab=a&b=c')
    expect(decodeOAuthState(state)).toEqual({ nonce: 'nonce-1', returnPath: '/projects/3?tab=a&b=c' })
  })

  it('never yields an off-site return path, even from a forged state', () => {
    expect(decodeOAuthState(`n.${encodeURIComponent('//evil.com')}`)?.returnPath).toBe('/')
    expect(decodeOAuthState(`n.${encodeURIComponent('https://evil.com')}`)?.returnPath).toBe('/')
  })

  it.each(['', 'no-dot', '.leading', 'n.%E0%A4%A'])('rejects a malformed state: %j', (state) => {
    expect(decodeOAuthState(state)).toBeNull()
  })
})
