import { test as base, type Browser, type BrowserContext } from '@playwright/test'
import { SEED_USERS, readTestSecret } from '../helpers/test-env'

export { expect } from '@playwright/test'
export { SEED_USERS }

// A browser context signed in as `email`. context.request shares the context's cookie jar, so
// the session cookie test-login sets is the one the pages see.
async function signedInContext(browser: Browser, baseURL: string | undefined, email: string): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL })
  const res = await ctx.request.post('/api/auth/test-login', { data: { testSecret: readTestSecret(), email } })
  if (!res.ok()) throw new Error(`test-login as ${email} failed: ${res.status()} ${await res.text()}`)
  return ctx
}

export const test = base.extend<{ adminCtx: BrowserContext; userCtx: BrowserContext }>({
  adminCtx: async ({ browser, baseURL }, use) => {
    const ctx = await signedInContext(browser, baseURL, SEED_USERS.admin.email)
    await use(ctx)
    await ctx.close()
  },
  userCtx: async ({ browser, baseURL }, use) => {
    const ctx = await signedInContext(browser, baseURL, SEED_USERS.user.email)
    await use(ctx)
    await ctx.close()
  },
})
