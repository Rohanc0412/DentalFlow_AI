import { expect, test, type APIRequestContext } from '@playwright/test'
import { clinicDate } from '../../shared/clinic-time'
import { appOrigin, demoPassword, localSql } from '../support/local-demo'

const HARBOR = '10000000-0000-4000-8000-000000000001'
const MESA = '10000000-0000-4000-8000-000000000002'
const PATIENT = '30000000-0000-4000-8000-000000000001'
const HARBOR_STAFF = '20000000-0000-4000-8000-000000000002'
const MESA_STAFF = '20000000-0000-4000-8000-000000000005'
const PROVIDER = '40000000-0000-4000-8000-000000000001'
const SERVICE = '50000000-0000-4000-8000-000000000001'
const HARBOR_ZONE = 'America/New_York'
const origin = { origin: appOrigin }
const dashboard = '/staff/dashboard?clinic=' + HARBOR
test.use({ trace: 'off' })

async function login(request: APIRequestContext, account: number, alias: string) {
  const response = await request.post('/api/auth/login', {
    headers: origin,
    data: { email: alias + '@example.invalid', password: demoPassword(account) },
  })
  expect(response.status()).toBe(200)
}

test('staff see a new authorized appointment live and can follow it to a patient profile', async ({
  browser,
  page,
}) => {
  const patient = await browser.newContext()
  const outsider = await browser.newContext()
  const startsAt = new Date(Date.now() + 10 * 60_000).toISOString()
  const day = clinicDate(startsAt, HARBOR_ZONE)
  const windowId = localSql(
    `
    insert into availability (clinic_id, provider_id, starts_at, ends_at)
    values (:'clinic', :'provider', :'start', :'start'::timestamptz + interval '1 hour') returning id
  `,
    { clinic: HARBOR, provider: PROVIDER, start: startsAt },
  )
  let appointment = ''
  try {
    const before = localSql(
      `
      select count(*) from appointments where clinic_id = :'clinic'
        and (starts_at at time zone 'America/New_York')::date = :'day'::date
    `,
      { clinic: HARBOR, day },
    )
    await login(page.request, 2, 'staff.a')
    await login(patient.request, 1, 'patient.a')
    await login(outsider.request, 5, 'staff.b')
    let streams = 0
    page.on('request', (request) => {
      if (
        request.url().includes('/api/appointments/realtime?') &&
        request.url().includes('scope=operations')
      )
        streams++
    })
    await page.goto(dashboard)
    await expect(page.getByRole('heading', { name: 'Staff portal' })).toBeVisible()
    await expect(page.getByText('Live updates active', { exact: true })).toBeVisible()
    const today = page.locator('[data-metric="Appointments today (including cancellations)"]')
    const created = await patient.request.post('/api/appointments', {
      headers: origin,
      data: { clinicId: HARBOR, providerId: PROVIDER, serviceId: SERVICE, startsAt },
    })
    expect(created.status()).toBe(201)
    appointment = (await created.json()).id
    const sameDay = clinicDate(new Date(), HARBOR_ZONE) === day
    if (sameDay) {
      await expect(today).toHaveText(String(Number(before) + 1))
      const card = page.getByRole('article').filter({
        has: page
          .getByRole('link', {
            name: 'Appointment details',
          })
          .and(page.locator('[href*="' + appointment + '"]')),
      })
      await expect(card).toContainText('Morgan Reed')
      await card.getByRole('link', { name: 'Patient documents' }).click()
      await expect(page.getByRole('heading', { name: 'Morgan Reed' })).toBeVisible()
    } else {
      await expect(today).toBeVisible()
      await page.getByRole('link', { name: 'Patients', exact: true }).click()
    }
    expect(streams).toBe(1)
    const period = await page.request.get('/api/analytics/appointments', {
      params: { clinicId: HARBOR, startDay: day, endDay: day },
    })
    expect((await period.json()).metrics.Appointments).toBe(Number(before) + 1)
    for (const request of [patient.request, outsider.request]) {
      expect(
        (await request.get('/api/staff/dashboard', { params: { clinicId: HARBOR } })).status(),
      ).toBe(403)
      expect(
        (
          await request.get('/api/analytics/appointments', { params: { clinicId: HARBOR } })
        ).status(),
      ).toBe(403)
      expect(
        (
          await request.get('/api/appointments/realtime', {
            params: { clinicId: HARBOR, scope: 'operations' },
          })
        ).status(),
      ).toBe(403)
      expect(
        (
          await request.get('/api/staff/patients/' + PATIENT, {
            params: { clinicId: HARBOR },
          })
        ).status(),
      ).toBe(403)
    }
    expect(
      (
        await outsider.request.get('/api/staff/patients/' + PATIENT, {
          params: { clinicId: MESA },
        })
      ).status(),
    ).toBe(404)
    expect(
      localSql(
        "select string_agg(event_type::text, ',' order by event_type) from notification_jobs where appointment_id = :'id'",
        {
          id: appointment,
        },
      ),
    ).toBe('booking_confirmation')
  } finally {
    await patient.close()
    await outsider.close()
    if (appointment)
      localSql(
        `
      delete from audit_logs where entity_id = :'id';
      delete from tasks where appointment_id = :'id';
      delete from notification_jobs where appointment_id = :'id';
      delete from appointments where id = :'id';
    `,
        { id: appointment },
      )
    localSql("delete from availability where id = :'id'", { id: windowId })
  }
})

test('mobile clinic staff can filter analytics and assign and close an administrative task', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  expect(
    (await request.get('/api/analytics/appointments', { params: { clinicId: HARBOR } })).status(),
  ).toBe(401)
  await login(page.request, 2, 'staff.a')
  let createdId: string | undefined

  async function openMenuItem(name: string) {
    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await page
      .getByRole('navigation', { name: 'Clinic operations' })
      .getByRole('link', { name, exact: true })
      .click()
  }

  const title = 'Fictional operations follow-up'
  const editor = page.getByRole('form', { name: 'Task editor' })
  try {
    const overviewRequest = /\/api\/staff\/dashboard\?/
    await page.route(overviewRequest, (route) => route.fulfill({ status: 503, json: {} }))
    await page.goto(dashboard)
    await expect(page.getByRole('heading', { name: 'Staff portal' })).toBeVisible()
    await expect(page.getByText('The clinic overview could not be loaded.')).toBeVisible()
    await page.unroute(overviewRequest)
    await page.getByRole('button', { name: 'Refresh overview' }).click()
    await expect(
      page.locator('[data-metric="Appointments today (including cancellations)"]'),
    ).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
    await openMenuItem('Patients')
    await page.getByLabel('Patient name').fill('Morgan Reed')
    await page.getByRole('button', { name: 'Search patients' }).click()
    await page.getByRole('link', { name: 'Morgan Reed', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Morgan Reed' })).toBeVisible()
    await openMenuItem('Tasks')
    await page.getByRole('button', { name: 'New task' }).click()
    await editor.getByLabel('Title').fill(title)
    await editor.getByRole('combobox', { name: 'Priority', exact: true }).selectOption('urgent')
    await editor.getByRole('combobox', { name: 'Assignee', exact: true }).selectOption(HARBOR_STAFF)
    const creation = page.waitForResponse(
      (response) => response.url().endsWith('/api/tasks') && response.request().method() === 'POST',
    )
    await editor.getByRole('button', { name: 'Save task' }).click()
    const created = await creation
    expect(created.status()).toBe(201)
    createdId = (await created.json()).id
    if (!createdId) throw new Error('The task response omitted its ID.')
    const task = page.getByRole('listitem').filter({ hasText: title })
    await expect(task).toContainText('Urgent')
    await expect(task).toContainText('Avery Ellis')
    await task.getByRole('button', { name: 'Edit task' }).click()
    await editor.getByRole('combobox', { name: 'Status', exact: true }).selectOption('in_progress')
    await editor.getByRole('button', { name: 'Save task' }).click()
    await expect(task).toContainText('In progress')
    await task.getByRole('button', { name: 'Edit task' }).click()
    await editor.getByRole('combobox', { name: 'Status', exact: true }).selectOption('completed')
    await editor.getByRole('button', { name: 'Save task' }).click()
    await expect(task).toContainText('Completed')

    await openMenuItem('Work queue')
    await expect(page.getByRole('heading', { name: 'Administrative work queue' })).toBeVisible()
    await expect(page.getByText(title, { exact: true })).toHaveCount(0)
    await openMenuItem('Analytics')
    await page.getByRole('combobox', { name: 'Date range', exact: true }).selectOption('custom')
    await page.getByLabel('Start date').fill('2030-03-12')
    await page.getByLabel('End date').fill('2030-03-12')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await expect(page.locator('[data-metric="Appointments"]')).toHaveText('2')
    await expect(
      page.getByRole('img', { name: 'Appointments by clinic day', exact: true }),
    ).toBeVisible()
    await page.getByLabel('Start date').fill('2001-03-12')
    await page.getByLabel('End date').fill('2001-03-12')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await expect(page.locator('[data-metric="Appointments"]')).toHaveText('0')
    await expect(page.locator('[data-metric="Completion rate (%)"]')).toHaveText('Unavailable')
    expect(
      (await page.request.get('/api/audit-logs', { params: { clinicId: HARBOR } })).status(),
    ).toBe(403)
    expect(
      (
        await page.request.get('/api/staff/patients', {
          params: { clinicId: HARBOR, page: 2, search: 'Morgan Reed' },
        })
      ).status(),
    ).toBe(200)
    expect(
      (
        await page.request.post('/api/tasks', {
          headers: origin,
          data: {
            clinicId: HARBOR,
            title,
            priority: 'urgent',
            assignedTo: MESA_STAFF,
            dueAt: null,
            notes: '',
          },
        })
      ).status(),
    ).toBe(400)
  } finally {
    if (createdId)
      localSql(
        `
      delete from audit_logs where entity_id = :'id';
      delete from tasks where id = :'id';
    `,
        { id: createdId },
      )
  }
})
