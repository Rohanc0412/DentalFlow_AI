import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { appOrigin, demoPassword } from '../support/local-demo'

const widths = [375, 768, 1280, 1366, 1920]
const harbor = '10000000-0000-4000-8000-000000000001'
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function inspect(page: Page, path: string, metric?: string) {
  const response = await page.goto(path)
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (metric) await expect(page.locator(`[data-metric="${metric}"]`)).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true)
  const { violations } = await new AxeBuilder({ page }).withTags(wcag).analyze()
  expect
    .soft(
      violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
      `${path} at ${page.viewportSize()?.width} px`,
    )
    .toEqual([])
}

async function authenticate(page: Page, alias: string, id: number) {
  const response = await page.request.post('/api/auth/login', {
    headers: { origin: appOrigin },
    data: { email: alias + '@example.invalid', password: demoPassword(id) },
  })
  expect(response.status()).toBe(200)
}

test('authentication has labels, a visible keyboard focus indicator and no axe violations', async ({
  page,
}) => {
  test.setTimeout(75_000)
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    await inspect(page, '/login')
    await expect(page.getByLabel('Email')).toBeEnabled()
    await page.keyboard.press('Tab')
    const focused = page.getByRole('link', { name: 'DentalFlow AI', exact: true })
    await expect(focused).toBeFocused()
    const focusVisible = await focused.evaluate((link) => {
      const style = window.getComputedStyle(link)
      return (
        (style.outlineStyle !== 'none' && style.outlineWidth !== '0px') ||
        style.boxShadow !== 'none'
      )
    })
    expect(focusVisible).toBe(true)
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Email')).toBeFocused()
  }
  for (const path of ['/register', '/forgot-password', '/reset-password']) {
    await inspect(page, path)
  }
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await inspect(page, '/')
  }
})

test('patient booking fits all widths and adjacent workflows pass an axe scan', async ({
  page,
}) => {
  test.setTimeout(75_000)
  await authenticate(page, 'patient.a', 1)
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    await inspect(page, `/patient/book?clinic=${harbor}`)
    await inspect(page, `/patient/dashboard?clinic=${harbor}`)
  }
  await page.setViewportSize({ width: 375, height: 812 })
  await inspect(page, `/patient/dashboard?clinic=${harbor}`)
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  await expect(menu).toBeEnabled()
  await menu.press('Enter')
  const navigation = page.getByRole('navigation', { name: 'Patient navigation' })
  await expect(navigation.getByRole('link', { name: 'Overview' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await page.getByRole('button', { name: 'Close menu' }).press('Enter')
  await expect(navigation).toBeHidden()
  for (const path of ['intake', 'documents', 'assistant', 'notifications']) {
    await inspect(page, `/patient/${path}?clinic=${harbor}`)
  }
})

test('staff analytics fits all widths and the mobile menu responds to the keyboard', async ({
  page,
}) => {
  test.setTimeout(75_000)
  await authenticate(page, 'staff.a', 2)
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    await inspect(page, `/staff/analytics?clinic=${harbor}`, 'Appointments')
  }
  await page.setViewportSize({ width: 375, height: 812 })
  await inspect(
    page,
    `/staff/dashboard?clinic=${harbor}`,
    'Appointments today (including cancellations)',
  )
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  await expect(menu).toBeEnabled()
  await menu.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Clinic operations' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused()
  await page.getByRole('button', { name: 'Close menu' }).press('Enter')
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  for (const path of ['intake', 'documents', 'tasks', 'knowledge']) {
    await inspect(page, `/staff/${path}?clinic=${harbor}`)
  }
})
