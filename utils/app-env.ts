// The value NUXT_APP_ENV has when nobody set it. Deliberately none of the named environments:
// a deployment that forgets the variable gets neither production's privileges nor a developer
// machine's (test-login, email codes echoed in responses). Production names itself in
// wrangler.toml [vars] (NUXT_APP_ENV = "production").
export const UNSET_APP_ENV = 'unset'

export function isProductionEnv(appEnv: unknown): boolean {
  return String(appEnv) === 'production'
}

// The two environments that only ever run on a developer's machine.
export function isLocalEnv(appEnv: unknown): boolean {
  const env = String(appEnv)
  return env === 'test' || env === 'development'
}
