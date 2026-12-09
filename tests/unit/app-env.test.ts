import { UNSET_APP_ENV, isLocalEnv, isProductionEnv } from '~/utils/app-env'

// A deployment that forgets NUXT_APP_ENV must get neither production's privileges nor a
// developer machine's (devCode in responses, test-login, mock email).
describe('app environment', () => {
  it('treats only the literal "production" as production', () => {
    expect(isProductionEnv('production')).toBe(true)
    for (const env of [UNSET_APP_ENV, '', undefined, null, 'staging', 'development', 'test', 'Production']) {
      expect(isProductionEnv(env)).toBe(false)
    }
  })

  it('treats only test and development as a developer machine', () => {
    expect(isLocalEnv('test')).toBe(true)
    expect(isLocalEnv('development')).toBe(true)
    for (const env of [UNSET_APP_ENV, '', undefined, 'staging', 'production']) {
      expect(isLocalEnv(env)).toBe(false)
    }
  })
})
