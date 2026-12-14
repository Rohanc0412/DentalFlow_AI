import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type APIResponse } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database.types'
import { COMPLETE_INTAKE } from '../support/extraction-fixtures'
import { INTAKE_FIXTURE } from '../support/intake-fixture'
import { appOrigin, demoPassword, localSql } from '../support/local-demo'

const harbor = '10000000-0000-4000-8000-000000000001'
const mesa = '10000000-0000-4000-8000-000000000002'
const provider = '40000000-0000-4000-8000-000000000001'
const service = '50000000-0000-4000-8000-000000000001'
const startsAt = '2030-06-06T13:00:00Z'
const headers = { origin: appOrigin }
const params = { clinicId: harbor }

async function signIn(request: APIRequestContext, alias: string, id: number) {
  const login = await request.post('/api/auth/login', {
    headers,
    data: { email: alias + '@example.invalid', password: demoPassword(id) },
  })
  expect(login.status()).toBe(200)
}

test('synthetic booking, intake, extraction, notification and policy answer stay clinic-scoped', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(90_000)
  const supabaseUrl = process.env.NUXT_PUBLIC_SUPABASE_URL
  const documentWorker = process.env.DOCUMENT_WORKER_SECRET
  const notificationWorker = process.env.NOTIFICATION_WORKER_SECRET
  const storageSecret = process.env.NUXT_DOCUMENT_STORAGE_SECRET
  if (
    !supabaseUrl ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(supabaseUrl) ||
    !documentWorker ||
    !notificationWorker ||
    !storageSecret
  ) {
    throw new Error('Use the disposable local stack with both mock workers.')
  }
  const storage = createClient<Database>(supabaseUrl, storageSecret, {
    auth: { persistSession: false },
  })
  const staff = await browser.newContext({ baseURL: appOrigin })
  const outsider = await browser.newContext({ baseURL: appOrigin })
  const patient = page.request
  const windowId = localSql(
    `insert into availability (clinic_id, provider_id, starts_at, ends_at)
      values (:'clinic', :'provider', :'start', :'start'::timestamptz + interval '90 minutes')
      returning id;`,
    { clinic: harbor, provider, start: startsAt },
  )
  const filename = `workflow-${randomUUID()}.txt`
  let appointmentId = ''
  let intakeId = ''
  let documentId = ''
  let policyId = ''
  const usageIds: string[] = []

  async function recordUsage(
    actor: string,
    kind: 'chat' | 'ingest',
    operation: () => Promise<APIResponse>,
  ) {
    const started = localSql('select clock_timestamp();')
    const response = await operation()
    const usageId = localSql(
      `select id from assistant_usage
       where actor_id = :'actor' and operation = :'kind' and created_at >= :'started'::timestamptz;`,
      { actor, kind, started },
    )
    if (/^[0-9a-f-]{36}$/.test(usageId)) usageIds.push(usageId)
    return response
  }

  try {
    await Promise.all([
      signIn(patient, 'patient.a', 1),
      signIn(staff.request, 'staff.a', 2),
      signIn(outsider.request, 'staff.b', 5),
    ])
    const booking = await patient.post('/api/appointments', {
      headers,
      data: { ...params, providerId: provider, serviceId: service, startsAt },
    })
    expect(booking.status()).toBe(201)
    appointmentId = (await booking.json()).id
    expect(
      localSql(
        `select string_agg(event_type::text, ',' order by event_type::text)
         from notification_jobs where appointment_id = :'id';`,
        { id: appointmentId },
      ),
    ).toBe('appointment_reminder,booking_confirmation,intake_reminder')

    const draft = await patient.post('/api/intake', {
      headers,
      data: { ...params, appointmentId },
    })
    expect(draft.status()).toBe(200)
    intakeId = (await draft.json()).id
    const intake = `/api/intake/${intakeId}`
    const saved = await patient.patch(intake, {
      headers,
      data: { ...params, revision: 1, form: INTAKE_FIXTURE },
    })
    expect(saved.status()).toBe(200)
    const { revision } = await saved.json()
    expect(
      (await patient.post(intake + '/submit', { headers, data: { ...params, revision } })).status(),
    ).toBe(200)

    const uploaded = await patient.post('/api/documents', {
      params,
      headers: {
        ...headers,
        'content-type': 'text/plain',
        'x-document-filename': filename,
        'idempotency-key': randomUUID(),
      },
      data: Buffer.from(COMPLETE_INTAKE),
    })
    expect(uploaded.status()).toBe(201)
    documentId = (await uploaded.json()).id
    expect(
      localSql("select status from document_jobs where document_id = :'id';", { id: documentId }),
    ).toBe('pending')

    const extractionRun = await request.post(supabaseUrl + '/functions/v1/process-document', {
      headers: { 'x-document-worker-secret': documentWorker },
      data: { documentId },
    })
    expect(await extractionRun.json()).toEqual({ outcome: 'review_required' })
    const staffPage = await staff.newPage()
    await staffPage.goto(`/staff/documents?clinic=${harbor}&document=${documentId}`)
    await expect(staffPage.getByLabel('Patient name', { exact: true })).toHaveValue('Avery Example')
    await staffPage.getByLabel('Reason for visit', { exact: true }).fill('Verified fictional visit')
    await staffPage.getByRole('button', { name: 'Approve extraction', exact: true }).click()
    await staffPage.getByRole('button', { name: 'Confirm review decision' }).click()
    await expect(staffPage.getByText('Review saved.', { exact: true })).toBeVisible()

    const intakeResponse = await staff.request.get(intake, { params })
    expect(intakeResponse.status()).toBe(200)
    const { intake: submitted } = await intakeResponse.json()
    expect(submitted.status).toBe('submitted')
    const taskId = localSql("select id from tasks where intake_form_id = :'id';", { id: intakeId })
    const task = await staff.request.get(`/api/tasks/${taskId}`, { params })
    expect(task.status()).toBe(200)
    const { title, priority, revision: taskRevision } = await task.json()
    expect(
      (
        await staff.request.patch(`/api/tasks/${taskId}`, {
          headers,
          data: {
            ...params,
            title,
            priority,
            revision: taskRevision,
            status: 'in_progress',
            assignedTo: '20000000-0000-4000-8000-000000000002',
            dueAt: null,
            notes: 'Fictional review in progress.',
          },
        })
      ).status(),
    ).toBe(200)
    expect(
      (
        await staff.request.post(intake + '/review', {
          headers,
          data: { ...params, revision: submitted.revision, action: 'approve' },
        })
      ).status(),
    ).toBe(200)
    expect(localSql("select status from tasks where id = :'id';", { id: taskId })).toBe('completed')

    const dispatched = await request.post(supabaseUrl + '/functions/v1/dispatch-notifications', {
      headers: { 'x-notification-worker-secret': notificationWorker },
      data: {},
    })
    expect(dispatched.status()).toBe(200)
    expect(await dispatched.json()).toMatchObject({ provider: 'mock' })
    await page.goto('/patient/notifications?clinic=' + harbor)
    await expect(page.getByText('Your appointment was booked.')).toBeVisible()

    const policy = await staff.request.post('/api/knowledge/documents', {
      headers,
      data: {
        ...params,
        title: 'Fictional Briar reception',
        category: 'location',
        content: '# Arrival\nThe Briar reception desk is beside the fictional blue entrance.',
      },
    })
    expect(policy.status()).toBe(201)
    policyId = (await policy.json()).id
    const savedPolicy = await staff.request.get(`/api/knowledge/documents/${policyId}`, { params })
    expect(savedPolicy.status()).toBe(200)
    const { version } = await savedPolicy.json()
    for (const action of ['ingest', 'publish']) {
      const changePolicy = () =>
        staff.request.post(`/api/knowledge/documents/${policyId}/action`, {
          headers,
          data: { ...params, action, version },
        })
      const transition =
        action === 'ingest'
          ? await recordUsage('20000000-0000-4000-8000-000000000002', 'ingest', changePolicy)
          : await changePolicy()
      expect(transition.status()).toBe(200)
    }
    const answer = await recordUsage('20000000-0000-4000-8000-000000000001', 'chat', () =>
      patient.post('/api/assistant/chat', {
        headers,
        data: { ...params, message: 'Where is the Briar reception desk?' },
      }),
    )
    expect(answer.status()).toBe(200)
    const { sources, status } = await answer.json()
    expect(status).toBe('answered')
    expect(sources.length > 0).toBe(true)
    const [citation] = sources
    expect(citation.documentId).toBe(policyId)
    const source = '/api/assistant/sources/' + citation.id
    expect(
      (await patient.get(source, { params: { ...params, version: citation.version } })).status(),
    ).toBe(200)
    expect(
      (
        await outsider.request.get(source, {
          params: { clinicId: mesa, version: citation.version },
        })
      ).status(),
    ).toBe(404)

    const metrics = await staff.request.get('/api/analytics/appointments', {
      params: { ...params, startDay: '2030-06-06', endDay: '2030-06-06' },
    })
    expect(metrics.status()).toBe(200)
    expect(await metrics.json()).toMatchObject({ metrics: { Appointments: 1 } })
    for (const path of [
      `/api/appointments/${appointmentId}`,
      intake,
      `/api/documents/${documentId}/download`,
      `/api/tasks/${taskId}`,
    ]) {
      expect((await outsider.request.get(path, { params })).status()).toBe(403)
      expect((await outsider.request.get(path, { params: { clinicId: mesa } })).status()).toBe(404)
      expect((await request.get(path, { params })).status()).toBe(401)
    }
  } finally {
    await Promise.all([staff.close(), outsider.close()])
    if (documentId) {
      const path = localSql("select storage_path from documents where id = :'id';", {
        id: documentId,
      })
      if (path) {
        const result = await storage.storage.from('patient-documents').remove([path])
        expect(result.error === null).toBe(true)
      }
    }
    localSql(
      `begin;
      create temporary table workflow_ids on commit drop as
        select id from ai_extractions where document_id = nullif(:'doc', '')::uuid
        union select nullif(:'doc', '')::uuid
        union select nullif(:'intake', '')::uuid
        union select nullif(:'policy', '')::uuid
        union select nullif(:'visit', '')::uuid;
      insert into workflow_ids
        select id from tasks where appointment_id = nullif(:'visit', '')::uuid
          or document_id = nullif(:'doc', '')::uuid;
      delete from audit_logs where entity_id in (select id from workflow_ids);
      delete from tasks where id in (select id from workflow_ids);
      delete from extraction_reviews where extraction_id in (select id from workflow_ids);
      delete from ai_extractions where id in (select id from workflow_ids);
      delete from document_jobs where document_id = nullif(:'doc', '')::uuid;
      delete from documents where id = nullif(:'doc', '')::uuid;
      delete from intake_review_notes where intake_form_id = nullif(:'intake', '')::uuid;
      delete from intake_forms where id = nullif(:'intake', '')::uuid;
      delete from notifications where appointment_id = nullif(:'visit', '')::uuid;
      delete from notification_jobs where appointment_id = nullif(:'visit', '')::uuid;
      delete from appointments where id = nullif(:'visit', '')::uuid;
      delete from availability where id = :'window';
      delete from knowledge_chunks where document_id = nullif(:'policy', '')::uuid;
      delete from knowledge_documents where id = nullif(:'policy', '')::uuid;
      delete from assistant_usage where id = any(string_to_array(:'usage', ',')::uuid[]);
      commit;`,
      {
        doc: documentId,
        intake: intakeId,
        policy: policyId,
        usage: usageIds.join(','),
        visit: appointmentId,
        window: windowId,
      },
    )
  }
})
