import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { INTAKE_FIXTURE } from '../support/intake-fixture'
import { appOrigin, demoPassword, localSql } from '../support/local-demo'

const HARBOR = '10000000-0000-4000-8000-000000000001'
const MESA = '10000000-0000-4000-8000-000000000002'
const MESA_VISIT = '70000000-0000-4000-8000-000000000003'
const ORIGIN = { origin: appOrigin }

test.use({ trace: 'off' })

async function signIn(page: Page, email: string, account: number, role: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email + '@example.invalid')
  await page.getByLabel('Password', { exact: true }).fill(demoPassword(account))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(new RegExp('/' + role + '/dashboard'))
}

function seedVisit(day: string) {
  const visitId = randomUUID()
  return localSql(
    `begin;
     insert into public.availability (id, clinic_id, provider_id, starts_at, ends_at)
     values (:'id', :'clinic', '40000000-0000-4000-8000-000000000001',
       (:'day' || ' 13:00Z')::timestamptz, (:'day' || ' 16:00Z')::timestamptz);
     insert into public.appointments (id, clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     values (:'id', :'clinic', '30000000-0000-4000-8000-000000000001',
       '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002',
       (:'day' || ' 13:00Z')::timestamptz, (:'day' || ' 13:45Z')::timestamptz)
     returning id;
     commit;`,
    { clinic: HARBOR, id: visitId, day },
  )
}

function cleanup(visitId: string) {
  localSql(
    `begin;
     create temporary table test_forms on commit drop as
       select id from public.intake_forms where appointment_id = :'id';
     delete from public.intake_review_notes where intake_form_id in (select id from test_forms);
     delete from public.tasks
       where appointment_id = :'id' or intake_form_id in (select id from test_forms);
     delete from public.audit_logs where entity_id = :'id' or entity_id in (select id from test_forms);
     delete from public.intake_forms where id in (select id from test_forms);
     delete from public.notification_jobs where appointment_id = :'id';
     delete from public.appointments where id = :'id';
     delete from public.availability where id = :'id';
     commit;`,
    { id: visitId },
  )
}

async function completeSections(page: Page, reason: string) {
  await page.getByLabel('Date of birth').fill(INTAKE_FIXTURE.birthDate)
  await page.getByLabel('Phone number', { exact: true }).fill(INTAKE_FIXTURE.phone)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByLabel('Reason for visit').fill(reason)
  await page.getByLabel('Dental visits and procedures').fill(INTAKE_FIXTURE.dentalHistory)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByLabel('Contact name').fill(INTAKE_FIXTURE.emergencyName)
  await page.getByLabel('Relationship').fill(INTAKE_FIXTURE.emergencyRelationship)
  await page.getByLabel('Contact phone number').fill(INTAKE_FIXTURE.emergencyPhone)
  await page.getByRole('button', { name: 'Next' }).click()
}

async function submitReview(page: Page) {
  await page.getByRole('checkbox', { name: /information is accurate/ }).check()
  await page.getByRole('checkbox', { name: /contains only synthetic data/ }).check()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Submit intake' }).click()
  await expect(page.getByRole('heading', { name: 'Original submission' })).toBeVisible()
}

test('mobile patient draft, required fields, staff correction, resubmission, and approval', async ({
  page,
  browser,
}) => {
  const visitId = seedVisit('2030-05-17')
  const staffContext = await browser.newContext({ baseURL: appOrigin })
  const visitorContext = await browser.newContext({ baseURL: appOrigin })
  const staff = await staffContext.newPage()
  const visitor = await visitorContext.newPage()
  const patientApi = page.request
  try {
    await page.setViewportSize({ width: 375, height: 812 })
    await Promise.all([
      signIn(page, 'patient.a', 1, 'patient'),
      signIn(staff, 'staff.a', 2, 'staff'),
    ])
    await page.getByRole('link', { name: 'My appointments' }).click()
    const visit = page.getByRole('article').filter({ hasText: 'Dental cleaning' })
    await expect(visit.getByText('Intake · Not started')).toBeVisible()
    await visit.getByRole('button', { name: 'Start intake' }).click()
    await expect(page.getByRole('heading', { name: 'Personal information' })).toBeVisible()
    await expect(page.getByLabel('Email address')).toHaveValue('patient.a@example.invalid')
    const firstId = new URL(page.url()).pathname.split('/').at(-1)
    if (!firstId) throw new Error('Expected an intake detail route.')
    const firstPath = '/api/intake/' + firstId
    const forbiddenAppointment = await patientApi.post('/api/intake', {
      headers: ORIGIN,
      data: { clinicId: HARBOR, appointmentId: MESA_VISIT },
    })
    expect(forbiddenAppointment.status()).toBe(404)

    await page.getByLabel('Full name').fill(INTAKE_FIXTURE.fullName)
    await page.getByRole('button', { name: 'Next' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#birthDate-error')).toBeVisible()
    await expect(page.getByLabel('Full name')).toHaveValue(INTAKE_FIXTURE.fullName)
    const draftUpdate = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === firstPath && response.request().method() === 'PATCH',
    )
    await page.getByRole('button', { name: 'Save draft' }).click()
    expect((await draftUpdate).status()).toBe(200)
    await expect(page.getByText('Draft saved.')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Full name')).toHaveValue(INTAKE_FIXTURE.fullName)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    const incomplete = await patientApi.post(firstPath + '/submit', {
      headers: ORIGIN,
      data: { clinicId: HARBOR, revision: 2 },
    })
    expect(incomplete.status()).toBe(400)
    expect((await incomplete.json()).data.fields).toMatchObject({
      birthDate: expect.any(String),
      fictional: expect.any(String),
    })
    const stale = await patientApi.patch(firstPath, {
      headers: ORIGIN,
      data: { clinicId: HARBOR, revision: 1, form: {} },
    })
    expect(stale.status()).toBe(409)
    await page.getByRole('link', { name: 'Back to my intake' }).click()
    await page
      .getByRole('article')
      .filter({ hasText: 'Dental cleaning' })
      .getByRole('link', { name: 'Resume intake draft' })
      .click()
    await expect(page.getByLabel('Full name')).toHaveValue(INTAKE_FIXTURE.fullName)

    await completeSections(page, INTAKE_FIXTURE.visitReason)
    await page.getByRole('button', { name: 'Submit intake' }).click()
    await expect(page.getByText('Confirm this acknowledgment.').first()).toBeVisible()
    await submitReview(page)
    await expect(page.getByText('Intake submitted for staff review.')).toBeVisible()
    const submittedEdit = await patientApi.patch(firstPath, {
      headers: ORIGIN,
      data: { clinicId: HARBOR, revision: 3, form: {} },
    })
    expect(submittedEdit.status()).toBe(409)
    const patientApproval = await patientApi.post(firstPath + '/review', {
      headers: ORIGIN,
      data: { clinicId: HARBOR, revision: 3, action: 'approve' },
    })
    expect(patientApproval.status()).toBe(403)

    const anonymous = await visitor.request.get(firstPath, { params: { clinicId: HARBOR } })
    expect(anonymous.status()).toBe(401)
    await visitor.goto(new URL(page.url()).pathname)
    await expect(visitor).toHaveURL(/\/login/)
    await signIn(visitor, 'patient.b', 4, 'patient')
    const otherPatient = await visitor.request.get(firstPath, { params: { clinicId: MESA } })
    expect(otherPatient.status()).toBe(404)
    expect(await otherPatient.text()).not.toContain(INTAKE_FIXTURE.fullName)

    await staff.getByRole('link', { name: 'Intake review' }).click()
    await staff.getByLabel('Search by patient name').fill('Morgan Reed')
    await staff.getByRole('button', { name: 'Search', exact: true }).click()
    await staff.getByLabel('Intake status').selectOption('submitted')
    await expect(staff.getByText('Required fields complete')).toBeVisible()
    await expect(staff.getByText(/Dental cleaning/)).toBeVisible()
    await staff.getByRole('link', { name: 'Open intake' }).click()
    await expect(staff.getByText(INTAKE_FIXTURE.visitReason, { exact: true })).toBeVisible()
    await staff.getByRole('button', { name: 'Start review' }).click()
    await expect(staff.getByText('Under review', { exact: true })).toBeVisible()
    await staff.getByLabel('Staff-only note (optional)').fill('Fictional internal note')
    await staff
      .getByLabel('Correction request for patient')
      .fill('Clarify the fictional visit reason.')
    await staff.getByRole('button', { name: 'Request changes' }).click()
    await expect(staff.getByText('Changes requested', { exact: true })).toBeVisible()

    await page.reload()
    await expect(page.getByText('Clarify the fictional visit reason.')).toBeVisible()
    await expect(page.getByText('Fictional internal note')).toHaveCount(0)
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByLabel('Reason for visit').fill('Corrected fictional reason')
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('button', { name: 'Next' }).click()
    await submitReview(page)
    await expect(page.getByText('Version 2', { exact: true })).toBeVisible()
    const secondPath = '/api/intake' + new URL(page.url()).pathname.replace('/patient/intake', '')
    const mesaContext = await browser.newContext({ baseURL: appOrigin })
    try {
      const mesa = await mesaContext.newPage()
      await signIn(mesa, 'staff.b', 5, 'staff')
      expect((await mesa.request.get(secondPath, { params: { clinicId: HARBOR } })).status()).toBe(
        403,
      )
      expect((await mesa.request.get(secondPath, { params: { clinicId: MESA } })).status()).toBe(
        404,
      )
      expect(
        (
          await mesa.request.post(secondPath + '/review', {
            headers: ORIGIN,
            data: { clinicId: HARBOR, revision: 1, action: 'approve' },
          })
        ).status(),
      ).toBe(403)
    } finally {
      await mesaContext.close()
    }

    await staff.getByRole('link', { name: 'Back to review queue' }).click()
    await staff.getByRole('link', { name: 'Open intake' }).click()
    await expect(staff.getByText('Corrected fictional reason', { exact: true })).toBeVisible()
    staff.once('dialog', (dialog) => dialog.accept())
    await staff.getByRole('button', { name: 'Approve intake' }).click()
    await expect(staff.getByText('Approved', { exact: true })).toBeVisible()
    await staff.getByRole('link', { name: /Version 1 · Changes requested/ }).click()
    await expect(staff.getByText(INTAKE_FIXTURE.visitReason, { exact: true })).toBeVisible()
    await expect(staff.getByText('Fictional internal note')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Approved', { exact: true })).toBeVisible()
    expect(
      (
        await patientApi.patch(secondPath, {
          headers: ORIGIN,
          data: { clinicId: HARBOR, revision: 2, form: INTAKE_FIXTURE },
        })
      ).status(),
    ).toBe(409)
    expect(
      localSql(
        `select string_agg(form.version || ':' || form.status || ':' || task.status, ',' order by form.version)
       from public.intake_forms form join public.tasks task on task.intake_form_id = form.id
       where form.appointment_id = :'id';`,
        { id: visitId },
      ),
    ).toBe('1:changes_requested:completed,2:approved:completed')
  } finally {
    await Promise.all([staffContext.close(), visitorContext.close()])
    cleanup(visitId)
  }
})

test('concurrent intake requests preserve one draft, one submission and one review task', async ({
  page,
}) => {
  const visitId = seedVisit('2030-05-18')
  try {
    await signIn(page, 'patient.a', 1, 'patient')
    const create = () =>
      page.request.post('/api/intake', {
        headers: ORIGIN,
        data: { clinicId: HARBOR, appointmentId: visitId },
      })
    const creates = await Promise.all([create(), create()])
    expect(creates.map((response) => response.status())).toEqual([200, 200])
    const { id } = await creates[0].json()
    expect((await creates[1].json()).id).toBe(id)
    const path = '/api/intake/' + id
    const save = (visitReason: string) =>
      page.request.patch(path, {
        headers: ORIGIN,
        data: { clinicId: HARBOR, revision: 1, form: { ...INTAKE_FIXTURE, visitReason } },
      })
    const saves = await Promise.all([
      save('First fictional reason'),
      save('Second fictional reason'),
    ])
    expect(saves.map((response) => response.status()).sort()).toEqual([200, 409])
    const submit = () =>
      page.request.post(path + '/submit', {
        headers: ORIGIN,
        data: { clinicId: HARBOR, revision: 2 },
      })
    const submissions = await Promise.all([submit(), submit()])
    expect(submissions.map((response) => response.status())).toEqual([200, 200])
    expect(
      localSql(
        `select count(*) || ':' || count(task.id) || ':' || count(audit.id)
       from public.intake_forms form
       left join public.tasks task on task.intake_form_id = form.id
       left join public.audit_logs audit on audit.entity_id = form.id and audit.action = 'intake_submitted'
       where form.appointment_id = :'id';`,
        { id: visitId },
      ),
    ).toBe('1:1:1')
  } finally {
    cleanup(visitId)
  }
})
