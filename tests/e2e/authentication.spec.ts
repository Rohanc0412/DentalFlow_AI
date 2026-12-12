import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const appOrigin = 'http://127.0.0.1:3000'
const inbox = 'http://127.0.0.1:54324'
const harbor = '10000000-0000-4000-8000-000000000001'
const mesa = '10000000-0000-4000-8000-000000000002'
const patientA = '30000000-0000-4000-8000-000000000001'
const patientB = '30000000-0000-4000-8000-000000000003'
const unclaimedA = '30000000-0000-4000-8000-000000000002'

test.use({ trace: 'off' })

function localSql(sql: string, variables: Record<string, string> = {}) {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'supabase_db_dentalflow-ai',
      'psql',
      '-U',
      'postgres',
      '-AtXq',
      '-v',
      'ON_ERROR_STOP=1',
      ...Object.entries(variables).flatMap(([key, value]) => ['-v', `${key}=${value}`]),
    ],
    { input: sql, encoding: 'utf8' },
  ).trim()
}

function demoPassword(id: number) {
  return `LocalDemo!20000000-0000-4000-8000-00000000000${id}`
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

async function inboxMessages(request: APIRequestContext, address: string) {
  const response = await request.get(inbox + '/api/v1/messages')
  if (!response.ok()) throw new Error('The local email inbox is unavailable.')
  const { messages }: { messages: { ID: string; Subject: string; To: { Address: string }[] }[] } =
    await response.json()
  return messages.filter((message) => message.To.some((recipient) => recipient.Address === address))
}

async function findEmailLink(
  request: APIRequestContext,
  address: string,
  subject: string,
  path: string,
) {
  let messageId = ''
  await expect
    .poll(
      async () => {
        const messages = await inboxMessages(request, address)
        messageId = messages.find((message) => message.Subject === subject)?.ID ?? ''
        return Boolean(messageId)
      },
      { timeout: 10_000 },
    )
    .toBe(true)
  const response = await request.get(inbox + '/api/v1/message/' + messageId)
  const message: { HTML: string } = await response.json()
  const link = message.HTML.match(/href="([^"]+)"/)?.[1]
  if (!link || new URL(link).origin !== appOrigin || new URL(link).pathname !== path) {
    throw new Error('The local email did not contain the expected application link.')
  }
  return link
}

function patientPath(clinic: string, patient: string) {
  return `/api/clinics/${clinic}/patients/${patient}`
}

test('anonymous and malformed sessions cannot open protected routes or APIs', async ({ page }) => {
  await page.goto('/admin/dashboard')
  await expect(page).toHaveURL('/login')
  expect((await page.request.get('/api/auth/me')).status()).toBe(401)
  expect((await page.request.get(patientPath(harbor, patientA))).status()).toBe(401)
  expect(
    (
      await page.request.get('/api/auth/me', {
        headers: { cookie: 'sb-127-auth-token=invalid-session' },
      })
    ).status(),
  ).toBe(401)
  expect(
    (
      await page.request.post('/api/auth/logout', {
        headers: { origin: 'http://127.0.0.1:3999' },
      })
    ).status(),
  ).toBe(403)
})

const roles = [
  { id: 1, email: 'patient.a', heading: 'Patient portal', clinic: harbor, route: 'patient' },
  { id: 2, email: 'staff.a', heading: 'Staff portal', clinic: harbor, route: 'staff' },
  { id: 3, email: 'admin.a', heading: 'Clinic administration', clinic: harbor, route: 'admin' },
  { id: 4, email: 'patient.b', heading: 'Patient portal', clinic: mesa, route: 'patient' },
  { id: 5, email: 'staff.b', heading: 'Staff portal', clinic: mesa, route: 'staff' },
  { id: 6, email: 'admin.b', heading: 'Clinic administration', clinic: mesa, route: 'admin' },
]

for (const identity of roles) {
  test(`${identity.email} sees and signs out of the authorized portal`, async ({ page }) => {
    await signIn(page, identity.email + '@example.invalid', demoPassword(identity.id))
    await expect(page.getByRole('heading', { name: identity.heading })).toBeVisible()
    const ownClinicPatient = identity.clinic === harbor ? patientA : patientB
    const otherClinic = identity.clinic === harbor ? mesa : harbor
    const crossClinicPatient = identity.clinic === harbor ? patientB : patientA
    expect((await page.request.get(patientPath(identity.clinic, ownClinicPatient))).status()).toBe(
      200,
    )
    expect(
      (await page.request.get(patientPath(identity.clinic, crossClinicPatient))).status(),
    ).toBe(404)
    expect((await page.request.get(patientPath(otherClinic, crossClinicPatient))).status()).toBe(
      403,
    )
    if (identity.id === 1) {
      expect((await page.request.get(patientPath(harbor, unclaimedA))).status()).toBe(404)
    }
    await page.goto(`/${identity.route}/dashboard?clinic=${otherClinic}`)
    await expect(page).toHaveURL('/no-access')
    await page.goto(`/${identity.route}/dashboard?clinic=${identity.clinic}`)
    await expect(page.getByRole('heading', { name: identity.heading })).toBeVisible()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/login')
    expect((await page.request.get('/api/auth/me')).status()).toBe(401)
  })
}

test('an unassigned account and a patient with forged role requests cannot gain clinic access', async ({
  page,
}) => {
  await signIn(page, 'unassigned@example.invalid', demoPassword(7))
  await expect(page).toHaveURL('/no-access')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/login')
  await signIn(page, 'patient.a@example.invalid', 'incorrect-demo-password')
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'Check your credentials and verify your email.',
  )
  await signIn(page, 'patient.a@example.invalid', demoPassword(1))
  await expect(page.getByRole('heading', { name: 'Patient portal' })).toBeVisible()
  await page.goto('/admin/dashboard')
  await expect(page).toHaveURL('/no-access')
  expect(
    (
      await page.request.post(`/api/clinics/${harbor}/invitations`, {
        headers: { origin: appOrigin },
        data: { email: 'patient.a@example.invalid', role: 'admin' },
      })
    ).status(),
  ).toBe(403)
  await page.goto('/patient/dashboard')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/login')
})

test('registration, verification, invitations, recovery, and session persistence', async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000)
  const address = `m03-e2e-${randomUUID()}@example.test`
  const initialPassword = 'Fictional-Initial-Password-42!'
  const replacementPassword = 'Fictional-Replacement-Password-42!'
  const adminContext = await browser.newContext({ baseURL: appOrigin })
  try {
    await page.goto('/register')
    await page.getByLabel('Name', { exact: true }).fill('Fictional Browser Patient')
    await page.getByLabel('Clinic', { exact: true }).selectOption(mesa)
    await page.getByLabel('Email').fill(address)
    await page.getByLabel('Password', { exact: true }).fill(initialPassword)
    await page.route('**/api/auth/register', (route) =>
      route.continue({
        postData: { ...route.request().postDataJSON(), role: 'admin' },
      }),
    )
    await page.getByRole('button', { name: 'Register', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Check your email for a confirmation link.')
    await signIn(page, address, initialPassword)
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Check your credentials and verify your email.',
    )

    const confirmation = await findEmailLink(
      page.request,
      address,
      'Confirm your DentalFlow AI email',
      '/confirm-email',
    )
    await page.goto(confirmation)
    await page.getByRole('button', { name: 'Confirm email' }).click()
    await expect(page.getByRole('heading', { name: 'Patient portal' })).toBeVisible()
    expect(
      localSql(
        "select m.role from public.clinic_memberships m join auth.users u on u.id = m.user_id where u.email = :'email';",
        { email: address },
      ),
    ).toBe('patient')
    const cookies = await page.context().cookies()
    expect(cookies.some((cookie) => cookie.name.includes('auth-token') && cookie.httpOnly)).toBe(
      true,
    )
    expect(await page.evaluate(() => document.cookie.includes('auth-token'))).toBe(false)
    const pageResponse = await page.request.get(`/patient/dashboard?clinic=${mesa}`)
    expect((await pageResponse.text()).includes('access_token')).toBe(false)
    expect(pageResponse.headers()['cache-control']).toContain('no-store')
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Patient portal' })).toBeVisible()

    const adminPage = await adminContext.newPage()
    await signIn(adminPage, 'admin.a@example.invalid', demoPassword(3))
    await expect(adminPage.getByRole('heading', { name: 'Clinic administration' })).toBeVisible()
    expect(
      (
        await adminPage.request.post(`/api/clinics/${mesa}/invitations`, {
          headers: { origin: appOrigin },
          data: { email: address, role: 'staff' },
        })
      ).status(),
    ).toBe(403)
    await adminPage.getByLabel('Recipient email').fill(address)
    await adminPage.getByRole('button', { name: 'Create invitation' }).click()
    const link = await adminPage.getByLabel('Invitation link').inputValue()
    await page.goto(link)
    await page.getByRole('button', { name: 'Accept invitation' }).click()
    await expect(page.getByRole('heading', { name: 'Staff portal' })).toBeVisible()
    expect(
      localSql(
        `
          select count(*) from public.audit_logs
          where clinic_id = :'clinic' and (
            (action = 'clinic_invitation_issued'
              and entity_id in (select id from public.clinic_invitations where email = :'email'))
            or (action = 'clinic_membership_granted'
              and entity_id in (select id from auth.users where email = :'email'))
          );
        `,
        { clinic: harbor, email: address },
      ),
    ).toBe('2')
    await page.getByRole('link', { name: 'Fictional Mesa Dental · Patient portal' }).click()
    await expect(page.getByRole('heading', { name: 'Patient portal' })).toBeVisible()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/login')
    expect(
      localSql(
        "select count(*) from auth.sessions s join auth.users u on u.id = s.user_id where u.email = :'email';",
        { email: address },
      ),
    ).toBe('0')

    await page.getByRole('link', { name: 'Forgot password?' }).click()
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible()
    await page.getByLabel('Email').fill(address)
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('status')).toContainText('check your email')
    const recovery = await findEmailLink(
      page.request,
      address,
      'Reset your DentalFlow AI password',
      '/reset-password',
    )
    await page.goto(recovery)
    await page.getByLabel('Password', { exact: true }).fill(replacementPassword)
    await page.getByRole('button', { name: 'Save password' }).click()
    await expect(page).toHaveURL('/login')
    await signIn(page, address, initialPassword)
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Check your credentials and verify your email.',
    )
    await signIn(page, address, replacementPassword)
    await expect(page.getByRole('heading', { name: 'Staff portal' })).toBeVisible()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/login')
  } finally {
    await adminContext.request.post('/api/auth/logout', { headers: { origin: appOrigin } })
    await adminContext.close()
    localSql(
      `
      begin;
      delete from public.audit_logs where entity_id in (
        select id from public.clinic_invitations where email = :'email'
        union select id from auth.users where email = :'email'
      );
      delete from public.clinic_invitations where email = :'email';
      delete from public.patients where user_id in (select id from auth.users where email = :'email');
      delete from public.clinic_memberships where user_id in (select id from auth.users where email = :'email');
      delete from public.profiles where id in (select id from auth.users where email = :'email');
      delete from auth.users where email = :'email';
      commit;
    `,
      { email: address },
    )
    const messageIds = (await inboxMessages(page.request, address)).map((message) => message.ID)
    if (messageIds.length) {
      const cleanup = await page.request.delete(inbox + '/api/v1/messages', {
        data: { IDs: messageIds },
      })
      expect(cleanup.ok()).toBe(true)
    }
  }
})
