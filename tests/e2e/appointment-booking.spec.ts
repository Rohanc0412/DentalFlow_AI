import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import type { AppointmentSlot } from '../../shared/appointment'
import { appOrigin, demoPassword, localSql } from '../support/local-demo'

const HARBOR = '10000000-0000-4000-8000-000000000001'
const MESA = '10000000-0000-4000-8000-000000000002'
const PROVIDER = '40000000-0000-4000-8000-000000000001'
const SERVICE = '50000000-0000-4000-8000-000000000001'
const OTHER_VISIT = '70000000-0000-4000-8000-000000000002'
const ORIGIN_HEADERS = { origin: appOrigin }

test.use({ trace: 'off' })

async function signIn(page: Page, email: string, account: number, dashboard: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email + '@example.invalid')
  await page.getByLabel('Password', { exact: true }).fill(demoPassword(account))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/${dashboard}/dashboard`))
}

function cleanup(day: string) {
  localSql(
    `begin;
     create temporary table test_visits on commit drop as
       select id from public.appointments
       where clinic_id = :'clinic' and starts_at >= :'day'::date
         and starts_at < :'day'::date + 1;
     delete from public.tasks where appointment_id in (select id from test_visits);
     delete from public.notifications where appointment_id in (select id from test_visits);
     delete from public.notification_jobs where appointment_id in (select id from test_visits);
     delete from public.audit_logs where entity_id in (select id from test_visits);
     delete from public.appointments where id in (select id from test_visits);
     delete from public.availability
       where provider_id = :'provider' and starts_at = (:'day' || ' 13:00Z')::timestamptz
         and ends_at = (:'day' || ' 16:00Z')::timestamptz;
     commit;`,
    { clinic: HARBOR, provider: PROVIDER, day },
  )
}

function assertVacantTestDay(day: string) {
  expect(
    localSql(
      `select
       (select count(*) from public.appointments where clinic_id = :'clinic'
        and starts_at >= :'day'::date and starts_at < :'day'::date + 1)
       +
       (select count(*) from public.availability where clinic_id = :'clinic'
        and starts_at < :'day'::date + 1 and ends_at > :'day'::date)`,
      { clinic: HARBOR, day },
    ),
    'Scheduling test dates require a clean fixture window',
  ).toBe('0')
}

async function getSlots(request: APIRequestContext, day: string) {
  const response = await request.get('/api/appointments/slots', {
    params: { clinicId: HARBOR, providerId: PROVIDER, serviceId: SERVICE, date: day },
  })
  expect(response.status()).toBe(200)
  const slots: AppointmentSlot[] = await response.json()
  return slots.map((slot) => new Date(slot.startsAt).toISOString())
}

test('mobile booking, private staff updates, reschedule, status, and cancellation', async ({
  page,
  browser,
}) => {
  const day = '2030-04-10'
  assertVacantTestDay(day)
  const staffContext = await browser.newContext({ baseURL: appOrigin })
  const mesaContext = await browser.newContext({ baseURL: appOrigin })
  const staff = await staffContext.newPage()
  const mesa = await mesaContext.newPage()
  try {
    await page.setViewportSize({ width: 375, height: 812 })
    await Promise.all([
      signIn(page, 'patient.a', 1, 'patient'),
      signIn(staff, 'staff.a', 2, 'staff'),
      signIn(mesa, 'staff.b', 5, 'staff'),
    ])

    await staff.getByRole('link', { name: 'Clinic appointments' }).click()
    await expect(
      staff.getByRole('status', { name: '' }).filter({ hasText: 'Live updates on' }),
    ).toBeVisible()
    await staff.getByLabel('Schedule date').fill(day)
    await staff.getByRole('button', { name: 'Manage services and availability' }).click()
    await staff.getByLabel('Availability provider').selectOption(PROVIDER)
    await staff.getByLabel('Window starts', { exact: true }).fill(day + 'T09:00')
    await staff.getByLabel('Window ends', { exact: true }).fill(day + 'T12:00')
    await staff.getByRole('button', { name: 'Add availability window' }).click()
    await expect(staff.getByText('Availability window saved.')).toBeVisible()
    await staff.getByRole('button', { name: 'Close scheduling settings' }).click()

    await mesa.getByRole('link', { name: 'Clinic appointments' }).click()
    await expect(mesa.getByText('Live updates on', { exact: true })).toBeVisible()
    await mesa.getByLabel('Schedule date').fill(day)
    await expect(mesa.getByText('No appointments match this view.')).toBeVisible()
    const blockedStream = await mesa.request.get('/api/appointments/realtime', {
      params: { clinicId: HARBOR, topic: `appointments:staff:${HARBOR}` },
    })
    expect(blockedStream.status()).toBe(403)
    const unauthenticated = await page.evaluate(async (clinicId) => {
      const response = await fetch(
        '/api/appointments/realtime?' + new URLSearchParams({ clinicId }),
        {
          credentials: 'omit',
        },
      )
      return response.status
    }, HARBOR)
    expect(unauthenticated).toBe(401)

    await page.getByRole('link', { name: 'Book an appointment' }).click()
    await page.getByLabel('Dental service').selectOption(SERVICE)
    await page.getByRole('combobox', { name: 'Provider', exact: true }).selectOption(PROVIDER)
    await page.getByLabel('Appointment date').fill(day)
    await page.getByRole('button', { name: 'Find times' }).click()
    await page.getByRole('radio', { name: '9:00 AM EDT' }).check()
    await expect(page.getByText(/9:00 AM EDT to 9:30 AM EDT/)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await page.getByRole('button', { name: 'Confirm booking' }).click()
    await expect(page.getByText(/Appointment booked for.*9:00 AM EDT/)).toBeVisible()
    const staffVisit = staff.getByRole('article').filter({ hasText: 'Dental exam' })
    await expect(staffVisit).toContainText('9:00 AM EDT')
    await expect(mesa.getByText('No appointments match this view.')).toBeVisible()
    expect(
      localSql(
        `select concat(extract(epoch from appointment.ends_at - appointment.starts_at)::int, ':', job.event_type)
       from public.appointments appointment join public.notification_jobs job on job.appointment_id = appointment.id
       where appointment.clinic_id = :'clinic' and appointment.starts_at = :'start'::timestamptz
         and job.event_type = 'booking_confirmation'`,
        { clinic: HARBOR, start: day + 'T13:00:00Z' },
      ),
    ).toBe('1800:booking_confirmation')

    await page.getByRole('link', { name: 'View my appointments' }).click()
    await expect(page.getByText('Live updates on', { exact: true })).toBeVisible()
    const patientVisit = page.getByRole('article').filter({ hasText: 'Apr 10, 2030' })
    await patientVisit.getByRole('button', { name: 'Reschedule' }).click()
    const reschedule = page.getByRole('region', { name: 'Reschedule appointment' })
    await reschedule.getByRole('button', { name: 'Find times' }).click()
    await reschedule.getByRole('radio', { name: '10:00 AM EDT' }).check()
    await reschedule.getByRole('button', { name: 'Confirm reschedule' }).click()
    await expect(page.getByText('Appointment rescheduled.')).toBeVisible()
    await expect(staffVisit).toContainText('10:00 AM EDT')
    expect(await getSlots(page.request, day)).toContain(day + 'T13:00:00.000Z')

    await staffVisit.getByRole('button', { name: 'Confirm appointment' }).click()
    await expect(patientVisit).toContainText('Confirmed')
    page.once('dialog', (dialog) => dialog.accept())
    await patientVisit.getByRole('button', { name: 'Cancel appointment' }).click()
    await expect(page.getByText('Appointment cancelled.')).toBeVisible()
    await expect(staffVisit).toContainText('Cancelled')
    expect(await getSlots(page.request, day)).toContain(day + 'T14:00:00.000Z')
    await page.getByRole('button', { name: 'Previous appointments' }).click()
    await expect(patientVisit).toContainText('Cancelled')

    await page.addInitScript(() => {
      const close = EventSource.prototype.close
      EventSource.prototype.close = function () {
        document.documentElement.dataset.schedulingStreamClosed = 'true'
        close.call(this)
      }
    })
    await page.reload()
    await expect(page.getByText('Live updates on', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Back to dashboard' }).click()
    await expect(page).toHaveURL(/\/patient\/dashboard/)
    await expect(page.locator('html')).toHaveAttribute('data-scheduling-stream-closed', 'true')
  } finally {
    await Promise.all([staffContext.close(), mesaContext.close()])
    cleanup(day)
  }
})

test('simultaneous bookings return one 201 and one 409 and reject invalid or unauthorized writes', async ({
  page,
  browser,
  request,
}) => {
  const day = '2030-04-11'
  assertVacantTestDay(day)
  const staffContext = await browser.newContext({ baseURL: appOrigin })
  const staff = await staffContext.newPage()
  const start = day + 'T13:00:00Z'
  const payload = { clinicId: HARBOR, providerId: PROVIDER, serviceId: SERVICE, startsAt: start }

  try {
    await Promise.all([
      signIn(page, 'patient.a', 1, 'patient'),
      signIn(staff, 'staff.a', 2, 'staff'),
    ])
    const availability = await staff.request.post('/api/providers/availability', {
      headers: ORIGIN_HEADERS,
      data: {
        action: 'create',
        clinicId: HARBOR,
        providerId: PROVIDER,
        startsAt: start,
        endsAt: day + 'T16:00:00Z',
      },
    })
    expect(availability.status()).toBe(200)

    const book = (session: APIRequestContext, data: Record<string, unknown>) =>
      session.post('/api/appointments', { data, headers: ORIGIN_HEADERS })
    expect(
      (await request.get('/api/appointments', { params: { clinicId: HARBOR } })).status(),
    ).toBe(401)
    expect((await book(request, payload)).status()).toBe(401)
    expect(
      (await book(page.request, { ...payload, startsAt: '2020-01-01T14:00:00Z' })).status(),
    ).toBe(400)
    expect((await book(page.request, { ...payload, startsAt: day + 'T15:45:00Z' })).status()).toBe(
      400,
    )
    expect((await book(page.request, { ...payload, durationMinutes: 5 })).status()).toBe(400)
    expect((await book(page.request, { ...payload, clinicId: MESA })).status()).toBe(403)
    expect((await book(staff.request, { ...payload, clinicId: MESA })).status()).toBe(403)
    expect(
      (
        await page.request.get(`/api/appointments/${OTHER_VISIT}`, { params: { clinicId: HARBOR } })
      ).status(),
    ).toBe(404)
    expect(
      (
        await page.request.patch(`/api/appointments/${OTHER_VISIT}`, {
          headers: ORIGIN_HEADERS,
          data: { clinicId: HARBOR, startsAt: start },
        })
      ).status(),
    ).toBe(404)
    expect(
      (
        await page.request.post(`/api/appointments/${OTHER_VISIT}/cancel`, {
          headers: ORIGIN_HEADERS,
          data: { clinicId: HARBOR },
        })
      ).status(),
    ).toBe(404)

    const races = await Promise.all([
      book(page.request, payload),
      book(staff.request, {
        ...payload,
        startsAt: day + 'T13:15:00Z',
        patientId: '30000000-0000-4000-8000-000000000002',
      }),
    ])
    expect(races.map((response) => response.status()).sort()).toEqual([201, 409])
    const conflict = races.find((response) => response.status() === 409)
    if (!conflict) throw new Error('Expected one scheduling conflict.')
    expect(await conflict.json()).toEqual({
      error: true,
      statusCode: 409,
      statusMessage: expect.any(String),
      requestId: conflict.headers()['x-request-id'],
    })
    const booked = races.find((response) => response.status() === 201)
    if (!booked) throw new Error('Expected one successful booking.')
    const { id }: { id: string } = await booked.json()
    expect(
      localSql(
        `select count(distinct appointment.id) || ':' || count(job.id)
       from public.appointments appointment left join public.notification_jobs job on job.appointment_id = appointment.id
       where appointment.clinic_id = :'clinic' and appointment.starts_at >= :'start'::timestamptz
         and appointment.starts_at < :'start'::timestamptz + interval '1 day'
         and appointment.status in ('scheduled', 'confirmed', 'checked_in')`,
        { clinic: HARBOR, start },
      ),
    ).toBe('1:3')

    const status = (session: APIRequestContext, next: string) =>
      session.patch(`/api/appointments/${id}/status`, {
        headers: ORIGIN_HEADERS,
        data: { clinicId: HARBOR, status: next },
      })
    expect((await status(page.request, 'checked_in')).status()).toBe(403)
    expect((await status(page.request, 'completed')).status()).toBe(403)
    expect((await status(staff.request, 'completed')).status()).toBe(409)
    for (const next of ['confirmed', 'checked_in', 'completed']) {
      expect((await status(staff.request, next)).status()).toBe(200)
    }
  } finally {
    await staffContext.close()
    cleanup(day)
  }
})
