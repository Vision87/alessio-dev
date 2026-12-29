import { expect, test } from '@playwright/test'

const locales = ['en', 'it', 'jp'] as const

test.describe('localized portfolio', () => {
  for (const locale of locales) {
    test(`renders ${locale} and matches its visual baseline`, async ({ page }) => {
      await page.goto(`/${locale}/`)
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.getByRole('main')).toBeVisible()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alessio Moioli')
      await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()

      await page.evaluate(async () => {
        await document.fonts.ready
        window.scrollTo(0, 0)
      })
      await expect(page).toHaveScreenshot(`portfolio-${locale}.png`, {
        fullPage: true,
      })
    })
  }

  test('supports locale switching', async ({ page }) => {
    await page.goto('/en/')
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'IT' }).click()
    await expect(page).toHaveURL(/\/it\/$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  })

  test('exposes primary section navigation', async ({ page }) => {
    await page.goto('/en/')
    const navigation = page.getByRole('navigation', { name: 'Main navigation' })

    for (const section of ['about', 'skills', 'experience', 'projects', 'contact']) {
      await expect(navigation.locator(`a[href="#${section}"]`)).toHaveCount(1)
    }
  })
})
