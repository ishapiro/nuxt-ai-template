import { test, expect } from '../fixtures/auth'

test.describe('navigation @mobile', () => {
  test('the menu opens, navigates and closes', async ({ page, isMobile }) => {
    await page.goto('/')
    if (isMobile) {
      await page.getByTestId('nav-mobile-toggle').click()
      const menu = page.getByTestId('nav-mobile-menu')
      await expect(menu).toBeVisible()
      await menu.getByRole('link', { name: 'About' }).click()
      await expect(page).toHaveURL(/\/about$/)
      await expect(menu).toBeHidden()
    } else {
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About' }).click()
      await expect(page).toHaveURL(/\/about$/)
    }
  })

  test('the account menu reaches the account page', async ({ userCtx, isMobile }) => {
    const page = await userCtx.newPage()
    await page.goto('/')
    if (isMobile) {
      await page.getByTestId('nav-mobile-toggle').click()
      await page.getByTestId('nav-mobile-account').click()
    } else {
      await page.getByTestId('nav-account-button').click()
      await page.getByTestId('nav-account-link').click()
    }
    await expect(page).toHaveURL(/\/account$/)
  })

  test('footer links resolve', async ({ page }) => {
    for (const path of ['/privacy', '/terms', '/about']) {
      const res = await page.goto(path)
      expect(res?.status()).toBe(200)
    }
  })
})
