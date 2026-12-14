import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database.types'
import { DOCUMENT_FIXTURES } from '../support/document-fixtures'
import { appOrigin, demoPassword, localSql } from '../support/local-demo'
import { AMBIGUOUS_INTAKE, COMPLETE_INTAKE } from '../support/extraction-fixtures'

const HARBOR = '10000000-0000-4000-8000-000000000001'
const storageUrl = process.env.NUXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
const workerSecret = process.env.DOCUMENT_WORKER_SECRET
const storageSecret = process.env.NUXT_DOCUMENT_STORAGE_SECRET
const origin = { origin: appOrigin }

test.use({ trace: 'off' })

async function login(request: APIRequestContext, account: number, user: string) {
  const response = await request.post('/api/auth/login', {
    headers: origin,
    data: { email: user + '@example.invalid', password: demoPassword(account) },
  })
  expect(response.status()).toBe(200)
}

function upload(
  request: APIRequestContext,
  content: string | Buffer,
  name: string,
  mime = 'text/plain',
) {
  return request.post('/api/documents', {
    params: { clinicId: HARBOR },
    headers: {
      ...origin,
      'content-type': mime,
      'idempotency-key': randomUUID(),
      'x-document-filename': name,
    },
    data: Buffer.from(content),
  })
}

test('mock Edge extraction is durable and authorized staff can correct and approve it', async ({
  browser,
  page,
  request,
}) => {
  if (
    !storageUrl ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(storageUrl) ||
    !workerSecret ||
    !storageSecret
  ) {
    throw new Error('Supply the local stack and mock Edge worker configuration.')
  }
  const workerUrl = storageUrl + '/functions/v1/process-document'
  const storage = createClient<Database>(storageUrl, storageSecret, {
    auth: { persistSession: false },
  })
  const patient = await browser.newContext()
  const outsider = await browser.newContext()
  const ids: string[] = []
  const filenamePrefix = 'm07-' + randomUUID()
  const accounts = localSql(
    "select md5(string_agg(row_to_json(p)::text, '' order by p.id)) from patients p;",
  )
  const intake = localSql('select count(*) from intake_forms;')

  function trigger(id: string, secret: string) {
    return request.post(workerUrl, {
      headers: { 'x-document-worker-secret': secret },
      data: { documentId: id },
    })
  }

  try {
    await login(patient.request, 1, 'patient.a')
    await login(page.request, 2, 'staff.a')
    await login(outsider.request, 5, 'staff.b')
    expect((await request.post(workerUrl, { data: {} })).status()).toBe(401)

    for (const [index, sample] of [
      COMPLETE_INTAKE,
      AMBIGUOUS_INTAKE,
      'x'.repeat(2_100_000),
    ].entries()) {
      const response = await upload(patient.request, sample, filenamePrefix + '-' + index + '.txt')
      expect(response.status()).toBe(201)
      const { id } = await response.json()
      ids.push(id)
    }
    const [id, partial, oversized] = ids
    if (!id || !partial || !oversized) throw new Error('Missing fixture documents')
    const calls = await Promise.all([trigger(id, workerSecret), trigger(id, workerSecret)])
    expect(calls.map((response) => response.status())).toEqual([200, 200])
    expect(
      (await Promise.all(calls.map((response) => response.json())))
        .map(({ outcome }) => outcome)
        .sort(),
    ).toEqual(['idle', 'review_required'])
    expect(await (await trigger(id, workerSecret)).json()).toEqual({ outcome: 'idle' })
    expect(await (await trigger(partial, workerSecret)).json()).toEqual({
      outcome: 'review_required',
    })
    expect(await (await trigger(oversized, workerSecret)).json()).toEqual({
      outcome: 'document_limit',
    })
    expect(
      localSql(
        "select status || ':' || failure_code from document_jobs where document_id = :'id';",
        { id: oversized },
      ),
    ).toBe('failed:document_limit')
    const pdf = DOCUMENT_FIXTURES.find(({ mimeType }) => mimeType === 'application/pdf')
    if (!pdf) throw new Error('Missing synthetic PDF fixture')
    const pdfUpload = await upload(
      patient.request,
      pdf.buffer,
      filenamePrefix + '-fixture.pdf',
      pdf.mimeType,
    )
    expect(pdfUpload.status()).toBe(201)
    const { id: pdfId } = await pdfUpload.json()
    ids.push(pdfId)
    expect(await (await trigger(pdfId, workerSecret)).json()).toEqual({
      outcome: 'review_required',
    })
    const endpoint = '/api/documents/' + id + '/extraction'
    const query = { params: { clinicId: HARBOR } }
    expect((await request.get(endpoint, query)).status()).toBe(401)
    expect((await outsider.request.get(endpoint, query)).status()).toBe(403)
    expect((await patient.request.get(endpoint, query)).status()).toBe(403)
    const before = await page.request.get(endpoint, query)
    expect(before.status()).toBe(200)
    expect(before.headers()['cache-control']).toBe('no-store')
    const { extraction: original } = await before.json()
    expect(original).toMatchObject({
      provider: 'mock',
      model: 'deterministic-fixture-v1',
      schema_version: 'intake-extraction-v1',
      review_status: 'review_required',
      input_tokens: null,
      output_tokens: null,
      original_result: {
        patientName: 'Avery Example',
        allergies: ['Latex'],
        email: 'avery@example.invalid',
      },
      validation_flags: { missingFields: [], ambiguousFields: [] },
    })
    const partialResponse = await page.request.get(
      '/api/documents/' + partial + '/extraction',
      query,
    )
    expect(await partialResponse.json()).toMatchObject({
      extraction: {
        original_result: { email: null, phone: null, emergencyContact: null },
        validation_flags: { ambiguousFields: ['phone'] },
      },
    })
    const staffReviewBody = {
      clinicId: HARBOR,
      revision: 0,
      decision: 'approve',
      notes: '',
      correction: {
        patientName: 'Avery Example',
        dateOfBirth: null,
        phone: null,
        email: null,
        reasonForVisit: 'Verified visit reason',
        allergies: null,
        medications: null,
        emergencyContact: null,
      },
    }
    for (const context of [patient, outsider]) {
      expect(
        (await context.request.post(endpoint, { headers: origin, data: staffReviewBody })).status(),
      ).toBe(403)
    }

    await page.setViewportSize({ width: 375, height: 850 })
    await page.goto('/staff/documents?clinic=' + HARBOR)
    await page.getByRole('button', { name: 'Awaiting review' }).click()
    await page.getByRole('link', { name: filenamePrefix + '-0.txt' }).click()
    await page.getByRole('button', { name: 'Load preview' }).click()
    await expect(page.getByTitle('Original synthetic document preview')).toBeVisible()
    await expect(page.getByText('Deterministic mock', { exact: false })).toBeVisible()
    await expect(page.getByLabel('Patient name', { exact: true })).toHaveValue('Avery Example')
    await page.getByLabel('Patient name', { exact: true }).focus()
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Date of birth', { exact: true })).toBeFocused()
    await page
      .getByLabel('Reason for visit', { exact: true })
      .fill('Verified routine cleaning request')
    await page.getByLabel('Review notes').fill('Compared with the fictional source.')
    await page.getByRole('button', { name: 'Approve extraction', exact: true }).click()
    await page.getByRole('button', { name: 'Confirm review decision' }).click()
    await expect(page.getByText('Review saved.', { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    const after = await (await page.request.get(endpoint, query)).json()
    expect(after.extraction.original_result).toEqual(original.original_result)
    expect(after.extraction).toMatchObject({
      review_status: 'approved',
      revision: 1,
      verified_correction: {
        phone: '+12125550101',
        reasonForVisit: 'Verified routine cleaning request',
      },
    })
    expect(after.history).toMatchObject([
      { revision: 1, decision: 'approve', notes: 'Compared with the fictional source.' },
    ])
    expect(
      (await page.request.post(endpoint, { headers: origin, data: staffReviewBody })).status(),
    ).toBe(409)
    const state = localSql(
      `select d.processing_status || ':' || j.status || ':' || t.status || ':' || count(a.id)
        from documents d join document_jobs j on j.document_id = d.id
        join ai_extractions x on x.document_id = d.id join tasks t on t.extraction_id = x.id
        join audit_logs a on a.entity_id = x.id and a.action = 'document.review_approve'
        where d.id = :'id' group by d.processing_status, j.status, t.status`,
      { id },
    )
    expect(state).toBe('approved:succeeded:completed:1')
    const patientView = await patient.request.get('/api/documents/' + id, query)
    expect(await patientView.json()).toMatchObject({ processing_status: 'approved' })
    const patientPage = await patient.newPage()
    await patientPage.goto('/patient/documents?clinic=' + HARBOR + '&document=' + id)
    await expect(patientPage.getByText('Reviewed', { exact: true })).toBeVisible()
    await expect(patientPage.getByText('Compared with the fictional source.')).toHaveCount(0)
    expect(
      localSql("select md5(string_agg(row_to_json(p)::text, '' order by p.id)) from patients p;"),
    ).toBe(accounts)
    expect(localSql('select count(*) from intake_forms;')).toBe(intake)
  } finally {
    for (const id of ids) {
      const path = localSql(
        "select storage_path from documents where id = :'id' and original_filename like :'prefix' || '%';",
        { id, prefix: filenamePrefix },
      )
      if (!path) continue
      const removed = await storage.storage.from('patient-documents').remove([path])
      expect(removed.error?.message).toBeUndefined()
      localSql(
        `begin;
        delete from tasks where document_id = :'id'
          or extraction_id in (select id from ai_extractions where document_id = :'id');
        delete from extraction_reviews
          where extraction_id in (select id from ai_extractions where document_id = :'id');
        delete from audit_logs where entity_id = :'id'
          or entity_id in (select id from ai_extractions where document_id = :'id');
        delete from ai_extractions where document_id = :'id';
        delete from document_jobs where document_id = :'id';
        delete from documents where id = :'id';
        commit;`,
        { id },
      )
    }
    await patient.close()
    await outsider.close()
  }
})
