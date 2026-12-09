import { test, expect, SEED_USERS } from '../fixtures/auth'

test.describe('admin users', () => {
  test('lists and searches users', async ({ adminCtx }) => {
    const page = await adminCtx.newPage()
    await page.goto('/admin/users')
    await page.getByTestId('user-search').fill(SEED_USERS.user.email)
    await expect(page.getByTestId('users-range')).toContainText('of 1 user')
  })

  test('opens a user and shows their details', async ({ adminCtx }) => {
    const page = await adminCtx.newPage()
    await page.goto('/admin/users')
    await page.getByTestId('user-search').fill(SEED_USERS.user.email)
    await page.getByRole('link', { name: SEED_USERS.user.name }).first().click()
    await expect(page.getByTestId('user-email')).toHaveText(SEED_USERS.user.email)
  })

  test('non-admins are turned away', async ({ userCtx }) => {
    const page = await userCtx.newPage()
    await page.goto('/admin/users')
    await expect(page).toHaveURL(/\/$/)
  })
})
