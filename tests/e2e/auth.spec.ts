import { test, expect, SEED_USERS } from '../fixtures/auth'

test.describe('sign-in and account', () => {
  test('signed-out visitors are sent to sign in, with the page they wanted remembered', async ({ page }) => {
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

    // Signing out really ends the session: the protected page sends them to sign in again.
    await page.goto('/api/auth/logout')
    await page.goto('/account')
    await expect(page).toHaveURL(/\/login/)

    // Forgotten password: sign in with a code instead, then replace the password without the old one.
    await page.getByTestId('email-input').fill(email)
    await page.getByTestId('email-continue').click()
    await page.getByTestId('email-use-code').click()
    const secondCode = (await page.getByTestId('email-dev-code').locator('span').innerText()).trim()
    await page.getByTestId('email-code-input').fill(secondCode)
    await page.getByTestId('email-verify').click()
    await expect(page).not.toHaveURL(/\/login/)
    await page.goto('/account')
    await expect(page.getByTestId('account-password-reset-note')).toBeVisible()
    await expect(page.getByTestId('account-password-current')).toHaveCount(0)
  })

  test('a person renames themselves, changes their password and signs in with it', async ({ page }) => {
    const email = `e2e-pw-${Date.now()}@example.test`
    const first = 'correct horse battery'
    const second = 'another horse battery'
    await page.goto('/login')
    await page.getByTestId('email-input').fill(email)
    await page.getByTestId('email-continue').click()
    const code = (await page.getByTestId('email-dev-code').locator('span').innerText()).trim()
    await page.getByTestId('email-code-input').fill(code)
    await page.getByTestId('email-verify').click()
    await page.getByTestId('email-password-new').fill(first)
    await page.getByTestId('email-password-confirm').fill(first)
    await page.getByTestId('email-password-submit').click()
    await expect(page).not.toHaveURL(/\/login/)

    // Sign in again with the password, so changing it asks for the current one.
    await page.goto('/api/auth/logout')
    await page.goto('/login')
    await page.getByTestId('email-input').fill(email)
    await page.getByTestId('email-continue').click()
    await page.getByTestId('email-password-input').fill(first)
    await page.getByTestId('email-signin').click()
    await expect(page).not.toHaveURL(/\/login/)

    await page.goto('/account')
    await page.getByTestId('account-name').fill('Renamed Person')
    await page.getByTestId('account-name-save').click()
    await expect(page.getByTestId('account-name-message')).toBeVisible()

    // A wrong current password is refused beside the field.
    await page.getByTestId('account-password-current').fill('not the password')
    await page.getByTestId('account-password-new').fill(second)
    await page.getByTestId('account-password-confirm').fill(second)
    await page.getByTestId('account-password-save').click()
    await expect(page.getByTestId('account-password-current-error')).toBeVisible()

    await page.getByTestId('account-password-current').fill(first)
    await page.getByTestId('account-password-new').fill(second)
    await page.getByTestId('account-password-confirm').fill(second)
    await page.getByTestId('account-password-save').click()
    await expect(page.getByTestId('account-password-success')).toBeVisible()

    // The name survived a reload, and the new password signs in.
    await page.reload()
    await expect(page.getByTestId('account-name')).toHaveValue('Renamed Person')
    await page.getByTestId('account-sign-out').click()
    await page.goto('/login')
    await page.getByTestId('email-input').fill(email)
    await page.getByTestId('email-continue').click()
    await page.getByTestId('email-password-input').fill(second)
    await page.getByTestId('email-signin').click()
    await expect(page).not.toHaveURL(/\/login/)
  })

  test('the account page shows the signed-in user', async ({ userCtx }) => {
    const page = await userCtx.newPage()
    await page.goto('/account')
    await expect(page.getByTestId('account-email')).toHaveText(SEED_USERS.user.email)
  })
})
