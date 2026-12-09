import { test, expect } from '../fixtures/auth'

test.describe('admin error log', () => {
  // The tabs change the request URL under one fixed cache key. If useApiFetch stopped watching
  // the URL, the page would keep showing the first tab's rows with no error anywhere.
  test('switching the source tab fetches that source', async ({ adminCtx }) => {
    const page = await adminCtx.newPage()
    await page.goto('/admin/errors')
    await expect(page.getByTestId('errors-tabs')).toBeVisible()
    const filtered = page.waitForResponse((res) => res.url().includes('/api/admin/errors') && res.url().includes('source=email'))
    await page.getByTestId('errors-tab-email').click()
    expect((await filtered).status()).toBe(200)
  })

  test('a signed-in non-admin is kept out', async ({ userCtx }) => {
    const page = await userCtx.newPage()
    await page.goto('/admin/errors')
    await expect(page).not.toHaveURL(/\/admin/)
  })
})
