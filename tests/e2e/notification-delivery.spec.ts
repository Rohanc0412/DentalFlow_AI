import { expect, test, type APIRequestContext } from '@playwright/test'
import { appOrigin, demoPassword, localSql } from '../support/local-demo'

const harbor = '10000000-0000-4000-8000-000000000001'
const mesa = '10000000-0000-4000-8000-000000000002'
const provider = '40000000-0000-4000-8000-000000000001'
const service = '50000000-0000-4000-8000-000000000001'
const origin = { origin: appOrigin }
const start = '2030-05-21T13:00:00Z'
const moved = '2030-05-21T14:00:00Z'

test.use({ trace: 'off', viewport: { width: 375, height: 812 } })

async function login(session: APIRequestContext, account: number, alias: string) {
  const response = await session.post('/api/auth/login', {
    headers: origin,
    data: { email: alias + '@example.invalid', password: demoPassword(account) },
  })
  expect(response.status()).toBe(200)
}

test('a patient booking reaches the mock dispatcher and the authorized mobile inbox', async ({
  page,
  browser,
  request,
}) => {
  const workerSecret = process.env.NOTIFICATION_WORKER_SECRET
  const supabaseUrl = process.env.NUXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
  if (!workerSecret || !supabaseUrl || !/^http:\/\/127\.0\.0\.1:\d+$/.test(supabaseUrl)) {
    throw new Error('Configure the dedicated local mock notification dispatcher for this suite.')
  }
  const workerUrl = supabaseUrl + '/functions/v1/dispatch-notifications'
  const outsider = await browser.newContext()
  const windowId = localSql(
    `insert into availability (clinic_id, provider_id, starts_at, ends_at)
     values (:'clinic', :'provider', :'start', :'start'::timestamptz + interval '3 hours') returning id;`,
    { clinic: harbor, provider, start },
  )
  let appointmentId = ''
  try {
    await login(page.request, 1, 'patient.a')
    await login(outsider.request, 4, 'patient.b')
    expect((await request.post(workerUrl, { data: {} })).status()).toBe(401)
    expect(
      (await request.get('/api/notifications', { params: { clinicId: harbor } })).status(),
    ).toBe(401)

    const book = () =>
      page.request.post('/api/appointments', {
        headers: origin,
        data: { clinicId: harbor, providerId: provider, serviceId: service, startsAt: start },
      })
    const booking = await book()
    expect(booking.status()).toBe(201)
    const booked: { id: string } = await booking.json()
    appointmentId = booked.id
    expect((await book()).status()).toBe(409)

    const dispatchers = await Promise.all(
      [1, 2].map(() =>
        request.post(workerUrl, {
          headers: { 'x-notification-worker-secret': workerSecret },
          data: {},
        }),
      ),
    )
    for (const dispatch of dispatchers) expect(dispatch.status()).toBe(200)
    const counts: { accepted: number; provider: string }[] = await Promise.all(
      dispatchers.map((dispatch) => dispatch.json()),
    )
    expect(counts.map((summary) => summary.provider)).toEqual(['mock', 'mock'])
    expect(counts.map((summary) => summary.accepted).sort()).toEqual([0, 1])
    expect(
      localSql(
        `select string_agg(event_type || ':' || status || ':' || attempts, ',' order by event_type)
       from notification_jobs where appointment_id = :'id';`,
        { id: appointmentId },
      ),
    ).toBe(
      'booking_confirmation:accepted:1,appointment_reminder:pending:0,intake_reminder:pending:0',
    )
    expect(
      localSql(
        `select count(*) from notification_jobs where appointment_id = :'id' and status = 'accepted'
       and provider_message_id = 'mock-' || id and accepted_at is not null and delivered_at is null;`,
        { id: appointmentId },
      ),
    ).toBe('1')

    await page.goto('/patient/dashboard?clinic=' + harbor)
    await page.getByRole('link', { name: 'Notifications 1 unread' }).click()
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible()
    await expect(page.getByText('Your appointment was booked.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'View my appointments' })).toHaveAttribute(
      'href',
      '/patient/appointments?clinic=' + harbor,
    )
    const markRead = page.getByRole('button', { name: 'Mark as read', exact: true })
    await expect(markRead).toBeEnabled()
    const readCompleted = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        /\/notifications\/[^/]+\/read$/.test(response.url()),
    )
    await markRead.press('Enter')
    expect((await readCompleted).status()).toBe(200)
    await expect(page.getByText('0 unread', { exact: true })).toBeVisible()

    const messageId = localSql("select id from notifications where appointment_id = :'id';", {
      id: appointmentId,
    })
    expect(
      (await outsider.request.get('/api/notifications', { params: { clinicId: harbor } })).status(),
    ).toBe(403)
    expect(
      (
        await outsider.request.patch(`/api/notifications/${messageId}/read`, {
          headers: origin,
          data: { clinicId: mesa },
        })
      ).status(),
    ).toBe(404)

    const reschedule = () =>
      page.request.patch(`/api/appointments/${appointmentId}`, {
        headers: origin,
        data: { clinicId: harbor, startsAt: moved },
      })
    const cancel = () =>
      page.request.post(`/api/appointments/${appointmentId}/cancel`, {
        headers: origin,
        data: { clinicId: harbor },
      })
    expect((await reschedule()).status()).toBe(200)
    expect((await reschedule()).status()).toBe(200)
    expect((await cancel()).status()).toBe(200)
    expect((await cancel()).status()).toBe(200)
    expect(
      localSql(
        `select count(*) || ':' || count(distinct idempotency_key) || ':' ||
        count(*) filter (where status = 'cancelled')
       from notification_jobs where appointment_id = :'id';`,
        { id: appointmentId },
      ),
    ).toBe('7:7:4')
    await page.reload()
    await expect(page.getByText('2 unread', { exact: true })).toBeVisible()
    await expect(page.getByText('Your appointment was cancelled.')).toBeVisible()
    await page.getByRole('button', { name: 'Mark all as read' }).click()
    await expect(page.getByText('0 unread', { exact: true })).toBeVisible()
  } finally {
    await outsider.close()
    if (appointmentId) {
      localSql(
        `delete from audit_logs where entity_id = :'id';
         delete from tasks where appointment_id = :'id';
         delete from notifications where appointment_id = :'id';
         delete from notification_jobs where appointment_id = :'id';
         delete from appointments where id = :'id';`,
        { id: appointmentId },
      )
    }
    localSql("delete from availability where id = :'id';", { id: windowId })
  }
})
