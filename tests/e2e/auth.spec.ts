import { test, expect, SEED_USERS } from '../fixtures/auth'

test.describe('sign-in and account', () => {
  test('signed-out visitors are sent to sign in, then back', async ({ page }) => {
    await page.goto('/account')
    await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)account$/)
  })

  test('a new person signs in with an emailed code and sets a password', async ({ page }) => {
    const email = `e2e-${Date.now()}@example.test`
    await page.goto('/login')
    await page.getByTestId('email-input').fill(email)
    await page.getByTestId('email-continue').click()
    // The test server shows the code on the page (devCode) instead of mailing it.
    const devCode = page.getByTestId('email-dev-code')
    await expect(devCode).toBeVisible()
    const code = (await devCode.locator('span').innerText()).trim()
    await page.getByTestId('email-code-input').fill(code)
    await page.getByTestId('email-verify').click()

    // A brand-new account sets its password before going on.
    await expect(page.getByTestId('email-password-intro')).toBeVisible()
    await page.getByTestId('email-password-new').fill('correct horse battery')
    await page.getByTestId('email-password-confirm').fill('correct horse battery')
    await page.getByTestId('email-password-submit').click()
    // Sign-in finishes with a full-page navigation off /login; wait for it before moving on.
    await expect(page).not.toHaveURL(/\/login/)

    await page.goto('/account')
    await expect(page.getByTestId('account-email')).toHaveText(email)
  })

  test('the account page shows the signed-in user', async ({ userCtx }) => {
    const page = await userCtx.newPage()
    await page.goto('/account')
    await expect(page.getByTestId('account-email')).toHaveText(SEED_USERS.user.email)
  })
})
