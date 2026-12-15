import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { createClient } from '@supabase/supabase-js'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import type { Database } from '../../types/database.types'
import {
  processMockDocument,
  recoverDocumentObjects,
} from '../../server/services/document-job.service'
import {
  documentStorageClient,
  PATIENT_DOCUMENT_BUCKET,
} from '../../server/services/document-storage.service'
import { DOCUMENT_MAX_BYTES } from '../../shared/document.schema'
import { DOCUMENT_FIXTURES } from '../support/document-fixtures'
import { appOrigin, demoPassword, localSql } from '../support/local-demo'

const HARBOR = '10000000-0000-4000-8000-000000000001'
const MESA = '10000000-0000-4000-8000-000000000002'
const PATIENT_A = '30000000-0000-4000-8000-000000000001'
const OWNER_A = '20000000-0000-4000-8000-000000000001'
const DOCUMENTS = '/api/documents'
const ORIGIN = { origin: appOrigin }
const TEXT = Buffer.from('Synthetic DentalFlow fixture for local verification.\n')

test.use({ trace: 'off' })

function localStorageConfig() {
  const settings = {
    ...(existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}),
    ...process.env,
  }
  const url = settings.NUXT_PUBLIC_SUPABASE_URL || settings.SUPABASE_URL
  const key = settings.NUXT_PUBLIC_SUPABASE_KEY || settings.SUPABASE_KEY
  const secret = settings.NUXT_DOCUMENT_STORAGE_SECRET
  if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || !key || !secret) {
    throw new Error(
      'Configure the local Supabase API URL, publishable key and document worker secret.',
    )
  }
  return { url, key, secret, admin: documentStorageClient(url, secret) }
}

async function logIn(request: APIRequestContext, email: string, password: string) {
  const result = await request.post('/api/auth/login', {
    headers: ORIGIN,
    data: { email, password },
  })
  expect(result.status()).toBe(200)
}

async function signInPage(page: Page, email: string, account: number, role: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email + '@example.invalid')
  await page.getByLabel('Password', { exact: true }).fill(demoPassword(account))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(new RegExp('/' + role + '/dashboard'))
}

function upload(
  request: APIRequestContext,
  filename: string,
  mime: string,
  data: Buffer,
  key = randomUUID(),
  query: Record<string, string> = { clinicId: HARBOR },
) {
  return request.post(DOCUMENTS, {
    params: query,
    headers: {
      ...ORIGIN,
      'content-type': mime,
      'x-document-filename': encodeURIComponent(filename),
      'idempotency-key': key,
    },
    data,
  })
}

function documentQuery(id: string, clinicId = HARBOR, path = '') {
  return `${DOCUMENTS}/${id}${path}?clinicId=${clinicId}`
}

function documentRow(id: string) {
  return localSql(
    `select concat_ws(':', d.storage_state, d.processing_status, j.status, j.attempts,
      count(o.id) over (), d.size_bytes, d.content_type)
    from documents d join document_jobs j on j.document_id = d.id
    left join storage.objects o on o.bucket_id = 'patient-documents' and o.name = d.storage_path
    where d.id = :'id';`,
    { id },
  )
}

async function cleanDocumentFixtures(prefix: string, ids: Set<string>) {
  const { admin } = localStorageConfig()
  const rows = localSql(
    "select id || ' ' || storage_path from documents where original_filename like :'prefix' || '%';",
    { prefix },
  )
  for (const row of rows.split('\n').filter(Boolean)) {
    const [id, path] = row.split(' ')
    if (!id || !path || !path.startsWith(HARBOR + '/' + PATIENT_A + '/')) {
      throw new Error('Unexpected fixture ownership in cleanup.')
    }
    const removed = await admin.storage.from(PATIENT_DOCUMENT_BUCKET).remove([path])
    expect(Boolean(removed.error)).toBe(false)
    ids.add(id)
  }
  for (const id of ids) {
    localSql(
      `begin;
         delete from tasks where document_id = :'id';
         delete from document_jobs where document_id = :'id';
         delete from documents where id = :'id';
         delete from audit_logs where entity_id = :'id';
         commit;`,
      { id },
    )
  }
}

async function withFixtures(run: (fixture: { prefix: string; ids: Set<string> }) => Promise<void>) {
  const prefix = 'qa-' + randomUUID()
  const ids = new Set<string>()
  try {
    await run({ prefix, ids })
  } finally {
    await cleanDocumentFixtures(prefix, ids)
  }
}

test('mobile patient uploads and downloads; staff see the original and mock state', async ({
  browser,
  page,
}) => {
  await withFixtures(async ({ prefix, ids }) => {
    const { admin } = localStorageConfig()
    await page.setViewportSize({ width: 375, height: 812 })
    await signInPage(page, 'patient.a', 1, 'patient')
    await page.getByRole('link', { name: 'My documents' }).click()
    await expect(page).toHaveURL(/\/patient\/documents/)
    const png = DOCUMENT_FIXTURES.find((fixture) => fixture.mimeType === 'image/png')
    if (!png) throw new Error('Missing synthetic PNG fixture.')
    const name = `${prefix}-${png.name}`
    const input = page.getByLabel('Choose a file')
    await input.setInputFiles({
      name: prefix + '.exe',
      mimeType: 'application/octet-stream',
      buffer: TEXT,
    })
    await page.getByRole('button', { name: 'Upload document' }).click()
    await expect(
      page.getByRole('alert').filter({ hasText: 'Choose a PDF, PNG, JPEG or TXT' }),
    ).toBeVisible()
    await input.setInputFiles({ ...png, name })
    const uploaded = page.waitForResponse(
      (response) => response.url().includes(DOCUMENTS) && response.status() === 201,
    )
    await page.getByRole('button', { name: 'Upload document' }).click()
    const { id }: { id: string } = await (await uploaded).json()
    ids.add(id)
    await expect(page.getByRole('status').filter({ hasText: 'Document uploaded.' })).toBeVisible()
    await expect(page.getByRole('link', { name })).toBeVisible()
    expect(documentRow(id)).toBe(`ready:pending:pending:0:1:${png.buffer.length}:image/png`)
    await page.getByRole('link', { name }).click()
    await expect(page.getByRole('article').getByText('Queued', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Prepare download' }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download original' }).click()
    expect(readFileSync(await (await download).path()).equals(png.buffer)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

    const staff = await browser.newPage()
    try {
      await signInPage(staff, 'staff.a', 2, 'staff')
      await staff.getByRole('link', { name: 'Clinic documents' }).click()
      await expect(staff).toHaveURL(/\/staff\/documents/)
      await staff.getByLabel('Filename').fill(name)
      await staff.getByRole('button', { name: 'Search' }).click()
      await staff.getByRole('link', { name }).click()
      await expect(staff.getByRole('heading', { name: 'Extraction preview' })).toBeVisible()
      await staff.getByRole('button', { name: 'Load preview' }).click()
      const preview = staff.getByRole('img', { name: 'Original synthetic document' })
      await expect(preview).toBeVisible()
      await expect
        .poll(() =>
          preview.evaluate((image) => image instanceof HTMLImageElement && image.naturalWidth),
        )
        .toBe(16)
      expect(
        await processMockDocument(admin, {
          outcome: 'permanent',
          leaseSeconds: 30,
          retrySeconds: 1,
          documentId: id,
        }),
      ).toBe('permanent')
      await staff.getByRole('button', { name: 'Refresh status' }).click()
      await expect(staff.getByText('Processing failed', { exact: true })).toBeVisible()
      await expect(
        staff.getByText('Document processing failed or the original file was missing.'),
      ).toBeVisible()
      await staff.getByRole('button', { name: 'Retry processing' }).click()
      await expect(
        staff.getByRole('status').filter({ hasText: 'Processing retry queued.' }),
      ).toBeVisible()
      expect(
        await processMockDocument(admin, {
          outcome: 'success',
          leaseSeconds: 30,
          retrySeconds: 1,
          documentId: id,
        }),
      ).toBe('success')
      await staff.getByRole('button', { name: 'Refresh status' }).click()
      await expect(
        staff.getByText('Processing completed without an extraction record.'),
      ).toBeVisible()
      expect(documentRow(id)).toBe(
        `ready:review_required:succeeded:2:1:${png.buffer.length}:image/png`,
      )
      const secondRetry = await staff.request.post(`${DOCUMENTS}/${id}/retry`, {
        headers: ORIGIN,
        data: { clinicId: HARBOR },
      })
      expect(secondRetry.status()).toBe(409)
    } finally {
      await staff.close()
    }
  })
})

test('four formats, idempotency, invalid payloads, private Storage and tenant access', async ({
  browser,
  page,
  request,
}) => {
  await withFixtures(async ({ prefix, ids }) => {
    const { url, key, admin } = localStorageConfig()
    await logIn(page.request, 'patient.a@example.invalid', demoPassword(1))
    const owner = createClient<Database>(url, key, { auth: { persistSession: false } })
    const login = await owner.auth.signInWithPassword({
      email: 'patient.a@example.invalid',
      password: demoPassword(1),
    })
    expect(Boolean(login.error)).toBe(false)
    const uploaded = []
    for (const fixture of DOCUMENT_FIXTURES) {
      const name = `${prefix}-${fixture.name}`
      const uploadKey = randomUUID()
      const response = await upload(page.request, name, fixture.mimeType, fixture.buffer, uploadKey)
      expect(response.status()).toBe(201)
      const { id }: { id: string } = await response.json()
      ids.add(id)
      expect(documentRow(id)).toBe(
        `ready:pending:pending:0:1:${fixture.buffer.length}:${fixture.mimeType}`,
      )
      uploaded.push({ id, fixture })
      const replay = await upload(page.request, name, fixture.mimeType, fixture.buffer, uploadKey)
      expect(replay.status()).toBe(200)
      expect(await replay.json()).toEqual({ id })
    }
    expect(new Set(uploaded.map(({ id }) => id)).size).toBe(4)
    const first = uploaded[0]
    if (!first) throw new Error('Missing the uploaded PDF fixture.')
    const { id, fixture } = first
    const path = localSql("select storage_path from documents where id = :'id';", { id })
    expect(path).toBe(`${HARBOR}/${PATIENT_A}/${id}.pdf`)

    const invalid = [
      [`${prefix}-empty.txt`, 'text/plain', Buffer.alloc(0), 400],
      [`${prefix}-oversize.txt`, 'text/plain', Buffer.alloc(DOCUMENT_MAX_BYTES + 1, 'x'), 413],
      [`${prefix}-fake.png`, 'image/png', TEXT, 400],
      [`${prefix}-unsupported.svg`, 'image/svg+xml', TEXT, 400],
      [`${prefix}/../outside.txt`, 'text/plain', TEXT, 400],
    ] as const
    for (const [name, mime, file, expected] of invalid) {
      expect((await upload(page.request, name, mime, file)).status()).toBe(expected)
    }
    expect(
      (
        await upload(page.request, prefix + '.txt', 'text/plain', TEXT, randomUUID(), {
          clinicId: HARBOR,
          patientId: PATIENT_A,
        })
      ).status(),
    ).toBe(400)
    expect(
      (
        await upload(page.request, prefix + '.txt', 'text/plain', TEXT, randomUUID(), {
          clinicId: MESA,
        })
      ).status(),
    ).toBe(403)
    expect((await upload(request, prefix + '.txt', 'text/plain', TEXT)).status()).toBe(401)
    expect(
      localSql("select count(*) from documents where original_filename like :'prefix' || '%';", {
        prefix,
      }),
    ).toBe('4')
    expect(
      localSql(
        `select count(*) from storage.objects o
       where o.bucket_id = 'patient-documents' and o.name like :'owner' || '/%'
         and not exists (select 1 from documents d where d.storage_path = o.name);`,
        { owner: HARBOR + '/' + PATIENT_A },
      ),
    ).toBe('0')

    expect(
      (
        await request.get(`${url}/storage/v1/object/public/${PATIENT_DOCUMENT_BUCKET}/${path}`)
      ).ok(),
    ).toBe(false)
    expect((await request.get(documentQuery(id, HARBOR, '/download'))).status()).toBe(401)
    const bucket = owner.storage.from(PATIENT_DOCUMENT_BUCKET)
    expect(
      (await bucket.list(HARBOR + '/' + PATIENT_A)).data?.some(
        (entry) => entry.name === id + '.pdf',
      ),
    ).toBe(true)
    expect(Boolean((await bucket.download(path)).error)).toBe(true)
    expect(Boolean((await bucket.createSignedUrl(path, 3600)).error)).toBe(true)
    expect(
      Boolean((await bucket.upload(path, TEXT, { contentType: 'text/plain', upsert: true })).error),
    ).toBe(true)
    expect(
      Boolean(
        (
          await bucket.upload(`${HARBOR}/${PATIENT_A}/${randomUUID()}.txt`, TEXT, {
            contentType: 'text/plain',
          })
        ).error,
      ),
    ).toBe(true)
    await bucket.remove([path])
    expect(Boolean((await admin.storage.from(PATIENT_DOCUMENT_BUCKET).info(path)).error)).toBe(
      false,
    )
    expect(
      Boolean(
        (await owner.from('documents').update({ processing_status: 'approved' }).eq('id', id))
          .error,
      ),
    ).toBe(true)
    expect(Boolean((await owner.rpc('claim_document_job')).error)).toBe(true)

    const privilegedBucket = admin.storage.from(PATIENT_DOCUMENT_BUCKET)
    const oversized = await privilegedBucket.upload(
      `${HARBOR}/${PATIENT_A}/${randomUUID()}.txt`,
      Buffer.alloc(DOCUMENT_MAX_BYTES + 1, 'x'),
      { contentType: 'text/plain' },
    )
    expect(Boolean(oversized.error)).toBe(true)
    const badMime = await privilegedBucket.upload(
      `${HARBOR}/${PATIENT_A}/${randomUUID()}.svg`,
      TEXT,
      { contentType: 'image/svg+xml' },
    )
    expect(Boolean(badMime.error)).toBe(true)

    const unrelatedEmail = `${prefix}@example.invalid`
    const password = randomUUID()
    const unrelated = await admin.auth.admin.createUser({
      email: unrelatedEmail,
      password,
      email_confirm: true,
      user_metadata: { name: 'Fictional Unrelated Patient', clinic_id: HARBOR },
    })
    const otherId = unrelated.data.user?.id
    if (!otherId) throw new Error('Could not create the unrelated synthetic patient.')
    const other = await browser.newPage()
    const mesaStaff = await browser.newPage()
    try {
      await logIn(other.request, unrelatedEmail, password)
      expect((await other.request.get(documentQuery(id, HARBOR, '/download'))).status()).toBe(404)
      expect((await other.request.get(documentQuery(id))).status()).toBe(404)
      expect((await other.request.delete(documentQuery(id), { headers: ORIGIN })).status()).toBe(
        404,
      )
      const otherClient = createClient<Database>(url, key, { auth: { persistSession: false } })
      expect(
        Boolean(
          (await otherClient.auth.signInWithPassword({ email: unrelatedEmail, password })).error,
        ),
      ).toBe(false)
      expect(
        (await otherClient.storage.from(PATIENT_DOCUMENT_BUCKET).list(HARBOR + '/' + PATIENT_A))
          .data,
      ).toEqual([])
      expect(
        Boolean((await otherClient.storage.from(PATIENT_DOCUMENT_BUCKET).download(path)).error),
      ).toBe(true)
      await logIn(mesaStaff.request, 'staff.b@example.invalid', demoPassword(5))
      expect((await mesaStaff.request.get(documentQuery(id, HARBOR, '/download'))).status()).toBe(
        403,
      )
      expect((await mesaStaff.request.get(documentQuery(id, MESA, '/download'))).status()).toBe(404)
      expect(
        (await mesaStaff.request.delete(documentQuery(id), { headers: ORIGIN })).status(),
      ).toBe(403)
    } finally {
      await other.close()
      await mesaStaff.close()
      localSql(
        `begin;
         delete from patients where user_id = :'id';
         delete from clinic_memberships where user_id = :'id';
         delete from profiles where id = :'id';
         commit;`,
        { id: otherId },
      )
      expect(Boolean((await admin.auth.admin.deleteUser(otherId)).error)).toBe(false)
    }

    const response = await page.request.get(documentQuery(id, HARBOR, '/download'))
    expect(response.status()).toBe(200)
    expect(response.headers()['cache-control']).toBe('no-store')
    const signed: { url: string; expiresIn: number } = await response.json()
    expect(Buffer.from(await (await fetch(signed.url)).arrayBuffer()).equals(fixture.buffer)).toBe(
      true,
    )
    expect(signed.expiresIn).toBe(5)
    await expect
      .poll(async () => (await fetch(signed.url, { cache: 'no-store' })).ok, {
        timeout: 8_000,
      })
      .toBe(false)
    expect(
      localSql(
        "select row_to_json(d)::text not like '%token=%' from documents d where id = :'id';",
        { id },
      ),
    ).toBe('t')

    await page.goto('/patient/documents?clinic=' + HARBOR + '&document=' + id)
    await page.getByRole('button', { name: 'Delete document' }).click()
    await page.getByRole('button', { name: 'Confirm deletion' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Document deleted.' })).toBeVisible()
    expect(documentRow(id)).toBe('')
    expect(Boolean((await privilegedBucket.info(path)).error)).toBe(true)
    expect((await page.request.get(documentQuery(id))).status()).toBe(404)

    const pending = uploaded[1]
    if (!pending) throw new Error('Missing the queued recovery fixture.')
    const deletion = await owner.rpc('request_document_deletion', {
      target_clinic: HARBOR,
      target_document: pending.id,
    })
    expect(Boolean(deletion.error)).toBe(false)
    expect((await page.request.get(documentQuery(pending.id))).status()).toBe(404)
    expect(documentRow(pending.id)).toContain('deleting:pending:pending:0:1:')
    expect(
      (await admin.rpc('purge_deleted_document', { target_document: pending.id })).error?.code,
    ).toBe('23505')
    expect(await recoverDocumentObjects(admin, pending.id)).toEqual({ removed: 1, pending: 0 })
    expect(documentRow(pending.id)).toBe('')
  })
})

test('concurrent leases fence stale claims and interrupted uploads have durable recovery', async ({
  page,
}) => {
  await withFixtures(async ({ prefix, ids }) => {
    const { admin } = localStorageConfig()
    await logIn(page.request, 'patient.a@example.invalid', demoPassword(1))
    const response = await upload(page.request, prefix + '-lease.txt', 'text/plain', TEXT)
    expect(response.status()).toBe(201)
    const { id }: { id: string } = await response.json()
    ids.add(id)
    const claims = await Promise.all([
      admin.rpc('claim_document_job', { lease_seconds: 45, target_document: id }),
      admin.rpc('claim_document_job', { lease_seconds: 45, target_document: id }),
    ])
    expect(claims.every((claim) => !claim.error)).toBe(true)
    expect(claims.map((claim) => claim.data?.length).sort()).toEqual([0, 1])
    const previous = claims.flatMap((claim) => claim.data ?? [])[0]
    if (!previous) throw new Error('Expected one claim.')
    expect(previous.attempt).toBe(1)
    expect(Date.parse(previous.lease_until) - Date.now()).toBeGreaterThan(35_000)
    localSql(
      "update document_jobs set lease_expires_at = now() - interval '1 second' where document_id = :'id';",
      { id },
    )
    const current = await admin
      .rpc('claim_document_job', { lease_seconds: 45, target_document: id })
      .single()
    expect(current.data?.attempt).toBe(2)
    const stale = await admin.rpc('finish_document_job', {
      target_job: previous.job_id,
      claim_attempt: 1,
      outcome: 'success',
    })
    expect(stale.data).toBe(false)
    const retried = await admin.rpc('finish_document_job', {
      target_job: previous.job_id,
      claim_attempt: 2,
      outcome: 'temporary',
      base_retry_seconds: 10,
    })
    expect(retried.data).toBe(true)
    expect(
      await processMockDocument(admin, {
        outcome: 'success',
        leaseSeconds: 30,
        retrySeconds: 1,
        documentId: id,
      }),
    ).toBe('idle')
    expect(
      localSql(
        "select (next_attempt_at > now() + interval '15 seconds') from document_jobs where document_id = :'id';",
        { id },
      ),
    ).toBe('t')
    localSql("update document_jobs set next_attempt_at = now() where document_id = :'id';", { id })
    const missingPath = localSql("select storage_path from documents where id = :'id';", { id })
    const bucket = admin.storage.from(PATIENT_DOCUMENT_BUCKET)
    expect(Boolean((await bucket.remove([missingPath])).error)).toBe(false)
    expect((await page.request.get(documentQuery(id, HARBOR, '/download'))).status()).toBe(404)
    expect(
      await processMockDocument(admin, {
        outcome: 'success',
        leaseSeconds: 30,
        retrySeconds: 1,
        documentId: id,
      }),
    ).toBe('permanent')
    expect(documentRow(id)).toContain('ready:failed:failed:3:0:')

    const reserve = await admin
      .rpc('reserve_document_upload', {
        target_clinic: HARBOR,
        actor: OWNER_A,
        request_key: randomUUID(),
        filename: prefix + '-interrupted.txt',
        mime_type: 'text/plain',
        file_bytes: TEXT.length,
        file_sha256: createHash('sha256').update(TEXT).digest('hex'),
      })
      .single()
    if (!reserve.data) throw new Error('Could not reserve the interrupted upload.')
    const orphan = reserve.data
    ids.add(orphan.document_id)
    expect(
      Boolean((await bucket.upload(orphan.object_path, TEXT, { contentType: 'text/plain' })).error),
    ).toBe(false)
    // Inject the same partial failure state a broken finalization leaves before the patient sees it.
    localSql(
      `insert into document_jobs (clinic_id, document_id, idempotency_key)
      values (:'clinic', :'id', 'forced:' || :'id');`,
      { clinic: HARBOR, id: orphan.document_id },
    )
    const failed = await admin.rpc('finalize_document_upload', {
      target_document: orphan.document_id,
      actor: OWNER_A,
    })
    expect(failed.error?.code).toBe('23505')
    expect((await page.request.get(documentQuery(orphan.document_id))).status()).toBe(404)
    expect(Boolean((await bucket.info(orphan.object_path)).error)).toBe(false)
    localSql(`update documents set updated_at = now() - interval '16 minutes' where id = :'id';`, {
      id: orphan.document_id,
    })
    expect(await recoverDocumentObjects(admin, orphan.document_id)).toEqual({
      removed: 1,
      pending: 0,
    })
    expect(Boolean((await bucket.info(orphan.object_path)).error)).toBe(true)
    expect(
      localSql("select count(*) from documents where id = :'id';", { id: orphan.document_id }),
    ).toBe('0')
    expect(
      localSql("select count(*) from document_jobs where document_id = :'id';", {
        id: orphan.document_id,
      }),
    ).toBe('0')
  })
})
