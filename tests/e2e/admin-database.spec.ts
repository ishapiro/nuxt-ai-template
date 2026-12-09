import { test, expect } from '../fixtures/auth'

test.describe('admin Database Performance page', () => {
  // The test server has no Cloudflare API token, which is also how a new project starts.
  test('shows the schema without Cloudflare credentials, and scans the tables', async ({ adminCtx }) => {
    const page = await adminCtx.newPage()
    await page.goto('/admin')
    await page.getByTestId('admin-card-database').click()
    await expect(page.getByTestId('database-cf-notice')).toBeVisible()
    await expect(page.getByTestId('database-traffic-unavailable')).toBeVisible()
    await expect(page.getByTestId('table-row-users')).toBeVisible()

    const scanned = page.waitForResponse((res) => res.url().includes('/api/admin/database/scan'))
    await page.getByTestId('database-scan').click()
    expect((await scanned).status()).toBe(200)
    await expect(page.getByTestId('database-action-error')).toHaveCount(0)
    // The seeded accounts are counted.
    await expect(page.getByTestId('table-row-users')).toContainText(/[1-9]/)
  })

  test('a signed-in non-admin is kept out', async ({ userCtx }) => {
    const page = await userCtx.newPage()
    await page.goto('/admin/database')
    await expect(page).not.toHaveURL(/\/admin/)
  })
})
