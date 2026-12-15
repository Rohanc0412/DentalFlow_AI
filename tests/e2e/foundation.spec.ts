import { expect, test } from '@playwright/test'

// Only the public smoke test produces a shareable trace in CI.
test.use({ trace: process.env.CI ? 'retain-on-failure' : undefined })

test('the foundation renders in Chromium without browser or server errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 500) errors.push(`HTTP ${response.status()} for ${response.url()}`)
  })

  const response = await page.goto('/')

  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1, name: 'DentalFlow AI' })).toBeVisible()
  await expect(
    page.getByText('Fictional clinics. Synthetic data only. Clinical use prohibited.'),
  ).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/\bdemo\b|demonstration/i)
  const html = await page.content()
  expect(html).not.toContain('openaiApiKey')
  expect(html).not.toContain('anthropicApiKey')
  expect(errors).toEqual([])
})
