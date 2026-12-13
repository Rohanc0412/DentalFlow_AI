# Private documents and mock processing

DentalFlow AI is a fictional demo. Use the synthetic fixtures in this guide and keep the application
out of clinical workflows.

The original Milestone 06 verification below uses the lease-only fixture worker. For the current
extraction and human review workflow, start the [Milestone 07 Edge Function](extraction-review.md).

## Routes and permissions

| Method and route                                   | Behavior                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/documents?clinicId=<uuid>`              | A patient uploads one raw file. Send its MIME type, byte length, percent-encoded basename in `X-Document-Filename`, and a UUID v4 in `Idempotency-Key`. The server derives patient ownership. Success returns `201` and a document ID. Identical replay after finalization returns `200` and the same ID. |
| `GET /api/documents?clinicId=<uuid>`               | A patient lists owned documents. Staff and administrators list their clinic's documents. Supports `page`, `status`, and staff filename `search`.                                                                                                                                                          |
| `GET /api/documents/<id>?clinicId=<uuid>`          | Returns authorized metadata, status, and permitted job details and actions.                                                                                                                                                                                                                               |
| `GET /api/documents/<id>/download?clinicId=<uuid>` | Returns `{ url, expiresIn }` for an authorized original. Defaults to `disposition=attachment`; `inline` supports staff previews.                                                                                                                                                                          |
| `DELETE /api/documents/<id>?clinicId=<uuid>`       | The patient owner may delete a never-claimed queued document or a failed document without an extraction. Returns `200` when removed and `202` when background cleanup is still needed.                                                                                                                    |
| `POST /api/documents/<id>/retry`                   | Same-clinic staff or administrators can queue one final attempt for an eligible failed job. Send JSON `{ "clinicId": "<uuid>" }`.                                                                                                                                                                         |

Patient, staff and administrator pages are `/patient/documents`, `/staff/documents` and
`/admin/documents`. For a specific clinic use `?clinic=<uuid>`. Add `&document=<uuid>` to open
a detail. Images and supported inline previews appear beside the staff extraction placeholder.
The **Open original in a new tab** control also works when a browser blocks embedded PDFs.

The migration configures private `patient-documents` and `clinic-knowledge` buckets in every
environment. Patient uploads accept PDF, PNG, JPEG and UTF-8 TXT up to 10 MiB. The knowledge bucket
has a 10 MiB cap and allows PDF and text. Its client access is reserved for the knowledge milestone.
The patient bucket stores objects at `<clinic-uuid>/<patient-uuid>/<document-uuid>.<extension>`.
JPEG files use `.jpg` in Storage. Validated basenames are metadata. The file checks verify type,
size, signatures, and UTF-8 controls. Comprehensive malware scanning is outside this milestone.

Database RLS limits visible metadata to the owner or authorized clinic staff. Storage RLS permits
authenticated metadata listings within the same scope. File delivery and writes go through Nitro to
enforce validation, short link lifetimes and audit events. Direct client uploads, replacement,
deletion and signing are denied. The Nitro service uses the private Storage secret for specific
object operations and calls worker-only SQL functions. User sessions still drive authorization.
Uploads require the application request to come through a loopback host, a loopback Supabase API,
and a configured secret. Hosted demo uploads are disabled.

Signed URLs are bearer links. Anyone possessing one can use it until it expires. The default expiry
is 60 seconds and the configured range is 1–120 seconds. The application issues URLs on request,
keeps responses out of cache, and records identity and document ID in the audit log. Keep signed
URLs out of tickets, screenshots, and logs. Per-process request and concurrent upload limits bound
Nitro work. The database retains at most 20 documents per patient, permits at most 20 new upload
reservations per patient per hour, and caps download authorization events at 60 per actor per minute.

## Job and storage lifecycle

The server reserves a hidden `uploading` document before transferring bytes. It then finalizes the
document and inserts its only pending job and upload audit event in one PostgreSQL transaction.
A repeated successful request with the same file and idempotency key resolves to the same document.
An in-flight key or a replay using different content conflicts. The original unique job key and
partial unique active-job index remain in force.

A failed upload or commit leaves the reservation hidden. After 15 minutes, the cleanup worker can
mark it `deleting` and remove the exact generated object through the Storage API. Deletions from
the patient portal immediately hide eligible documents. If either removal step fails, the
`deleting` row remains as a durable cleanup record. The database permits purging only after the
object is gone. Cleanup is a bounded manual local operation in Milestone 06.

A job claim uses `FOR UPDATE SKIP LOCKED`, increments its attempt number, and sets a lease. Each
completion must present the current attempt number before its lease expires. The worker can reclaim
expired leases, and an expired last attempt becomes terminal. Temporary failures return to
`pending` with exponential backoff capped at 15 minutes, with three automatic attempts by default.
A failed job can receive one staff-authorized final attempt under its original idempotency key.
Mock success sets `succeeded` on the job and `review_required` on the document. The deterministic
mock verifies object existence and records workflow status. Actual extraction, approval, and
provider calls belong to Milestone 07.

## Independent PowerShell, VS Code, Studio and browser verification

The automated coverage and actual results are in the [implementation tracker](implementation-status.md).
The steps below are for project-owner confirmation. Use a disposable stack for the full walkthrough
so completed synthetic uploads and local test users can all be removed together. In VS Code open the
repository and a PowerShell terminal. Start Docker Desktop and run:

```powershell
npm.cmd ci
npx.cmd playwright install chromium
$qa = '.cache/dentalflow-documents-manual'
New-Item -ItemType Directory -Force "$qa/supabase" | Out-Null
Copy-Item -Recurse supabase/migrations, supabase/templates, supabase/tests "$qa/supabase"
Copy-Item supabase/seed.sql "$qa/supabase"
$config = (Get-Content supabase/config.jsonc -Raw).Replace(
  '"dentalflow-ai"', '"dentalflow-ai-documents-manual"'
).Replace('5432', '5732').Replace('127.0.0.1:3000', '127.0.0.1:3108')
[IO.File]::WriteAllText((Join-Path $PWD "$qa/supabase/config.jsonc"), $config)
npx.cmd supabase --workdir $qa start
npx.cmd supabase --workdir $qa test db --local
$local = npx.cmd supabase --workdir $qa status -o json | ConvertFrom-Json
if ($local.API_URL -ne 'http://127.0.0.1:57321') { throw 'Unexpected Supabase target' }
$env:NUXT_PUBLIC_SUPABASE_URL = $local.API_URL
$env:NUXT_PUBLIC_SUPABASE_KEY = $local.PUBLISHABLE_KEY
$env:NUXT_DOCUMENT_STORAGE_SECRET = $local.SECRET_KEY
$env:NUXT_DOCUMENT_LINK_SECONDS = '10'
npm.cmd run dev -- --port 3108
```

Use that same terminal for the worker after stopping Nuxt or copy the four private and public
environment assignments into a second terminal after loading `$local` there. For the regular
development stack, use `npx.cmd supabase start` and `npm.cmd run dev`. Apply any pending migrations
with `npx.cmd supabase db push --local` after checking its `--dry-run` output. Set
`NUXT_DOCUMENT_STORAGE_SECRET` in the ignored `.env` using the local-only secret or export it into
the terminal. Retain any existing `.env` settings.

### Generate fixtures and open the portal

In a second terminal generate the four supported examples, an unsupported extension and an oversized
file. The fixture generator writes into the Git-ignored `.cache` directory.

```powershell
node --input-type=module -e "import { DOCUMENT_FIXTURES } from './tests/support/document-fixtures.ts'; import { mkdirSync, writeFileSync } from 'node:fs'; mkdirSync('.cache/document-samples', { recursive: true }); for (const f of DOCUMENT_FIXTURES) writeFileSync('.cache/document-samples/' + f.name, f.buffer)"
Set-Content .cache/document-samples/unsupported.svg '<svg></svg>'
Set-Content .cache/document-samples/mismatch.png 'Fictional text with an incorrect extension.'
$oversized = [IO.File]::Create((Join-Path $PWD '.cache/document-samples/oversized.txt'))
try { $oversized.SetLength(10485761) } finally { $oversized.Dispose() }
```

Use separate browser profiles or separate browser applications for each role. Open
`http://127.0.0.1:3108/login`. The seeded local password for each account is
`LocalDemo!20000000-0000-4000-8000-00000000000N` with `N` from the table.

| Account                     | N   | Route                |
| --------------------------- | --- | -------------------- |
| `patient.a@example.invalid` | 1   | `/patient/documents` |
| `staff.a@example.invalid`   | 2   | `/staff/documents`   |
| `admin.a@example.invalid`   | 3   | `/admin/documents`   |
| `patient.b@example.invalid` | 4   | `/patient/documents` |
| `staff.b@example.invalid`   | 5   | `/staff/documents`   |

1. In the Harbor patient session, open **My documents** and upload the four `sample.*` files.
   Each should show **Document uploaded** and **Queued**. Open DevTools responsive mode at 375 px
   and confirm the form, list and detail fit the viewport. Verify keyboard access by tabbing from
   the file input to **Upload document**.
2. Try `unsupported.svg`, `oversized.txt` and `mismatch.png`. Expect an unsupported-file
   message, a 10 MiB message and a signature mismatch message. The list count should stay at four.
3. Open `sample.png`. Click **Prepare download**, then **Download original**. The original should
   download as a PNG. In DevTools Network, inspect a fresh `/download` response. Open its signed URL
   immediately in a separate browser, then reload it after 12 seconds with DevTools **Disable
   cache** enabled. The fresh request should fail after expiration. Avoid recording the URL.
4. In Harbor staff and administrator sessions, open **Clinic documents**. Search for `sample.png`.
   Verify the patient, format, timestamp and queued job. Select **Load preview**. The PNG should
   render beside the mock extraction panel. The patient uploader and delete control should be absent.
5. Copy the document UUID from the patient detail query. Request
   `/api/documents/<id>/download?clinicId=10000000-0000-4000-8000-000000000001` in a signed-out
   session, the Mesa patient session, and the Mesa staff session. Expect 401, 403 and 403 respectively.
   Substituting the Mesa clinic UUID ending in `0002` should give Mesa staff a 404. An unsigned
   Storage public URL under `/storage/v1/object/public/patient-documents/<object-path>` should fail.
   To test an unrelated Harbor patient, register a fictional account for Harbor and confirm it in
   the local inbox at `http://127.0.0.1:57324`. As that new user, request the Harbor URL. Expect 404
   despite matching clinic membership.
6. Choose one untouched queued TXT or JPEG as a deletion probe. In the patient detail, select
   **Delete document** and **Confirm deletion**. Expect the document, job and object to disappear.
   Keep the other files for the processing checks.

### Inspect Storage and PostgreSQL

Open Studio at `http://127.0.0.1:57323`. Confirm the two buckets are private in **Storage**.
Open `patient-documents` and follow the clinic and patient UUID folders. Expect one object per
remaining uploaded document with a generated name. Use **SQL Editor** for these read-only queries:

```sql
select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id in ('patient-documents', 'clinic-knowledge');

select d.id, d.clinic_id, d.patient_id, d.original_filename, d.content_type, d.size_bytes,
       d.storage_path, d.storage_state, d.processing_status, o.id as object_id,
       j.status as job_status, j.attempts, j.max_attempts, j.lease_expires_at,
       j.next_attempt_at, j.failure_code, j.idempotency_key
from public.documents d
left join storage.objects o on o.bucket_id = 'patient-documents' and o.name = d.storage_path
left join public.document_jobs j on (j.clinic_id, j.document_id) = (d.clinic_id, d.id)
order by d.created_at desc;

select tablename, indexname, indexdef from pg_indexes
where schemaname = 'public' and tablename in ('documents', 'document_jobs');

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid)
from pg_constraint where conrelid in ('public.documents'::regclass, 'public.document_jobs'::regclass);

select policyname, cmd, roles from pg_policies
where (schemaname, tablename) in (('storage','objects'), ('public','documents'));

select action, entity_id, created_at from public.audit_logs
where action like 'document.%' order by created_at desc;
```

Expect unique object paths, the composite clinic/patient and clinic/document foreign keys, a unique
idempotency key and a partial one-active-job index. Audit rows should contain event metadata only.

### Replay an upload request from PowerShell

With the disposable Nuxt server and generated samples available, open a fresh PowerShell terminal.
Create a patient session and submit the same bytes and idempotency key twice.

```powershell
$base = 'http://127.0.0.1:3108'
$originHeader = @{ Origin = $base }
$login = @{ email = 'patient.a@example.invalid'; password = 'LocalDemo!20000000-0000-4000-8000-000000000001' }
Invoke-WebRequest "$base/api/auth/login" -Method Post -UseBasicParsing -SessionVariable documentSession -Headers $originHeader -ContentType 'application/json' -Body ($login | ConvertTo-Json -Compress) | Out-Null
$url = "$base/api/documents?clinicId=10000000-0000-4000-8000-000000000001"
$uploadHeaders = @{
  Origin = $base
  'X-Document-Filename' = 'replay-sample.txt'
  'Idempotency-Key' = [guid]::NewGuid().ToString()
}
$sample = '.cache/document-samples/sample.txt'
$first = Invoke-WebRequest $url -Method Post -UseBasicParsing -WebSession $documentSession -Headers $uploadHeaders -ContentType 'text/plain' -InFile $sample
$second = Invoke-WebRequest $url -Method Post -UseBasicParsing -WebSession $documentSession -Headers $uploadHeaders -ContentType 'text/plain' -InFile $sample
$first.StatusCode, $second.StatusCode, ($first.Content -eq $second.Content)
```

Expect `201`, `200`, and `True`. Use the Studio query above to confirm one row, one object and one
pending job for the returned ID. Delete this queued probe from the patient portal when finished.

### Process, retry and recover

In a terminal with the local variables set, assign `$doc` to a pending document UUID and run:

```powershell
$doc = '<document UUID from Studio>'
$env:DOCUMENT_RETRY_SECONDS = '3'
node scripts/process-documents.ts temporary $doc
Start-Sleep -Seconds 4
node scripts/process-documents.ts permanent $doc
```

The first run returns **temporary** and keeps the job pending until the recorded due time. The
second leaves the job and document failed. In the Harbor staff detail, select **Refresh status**,
then **Retry processing**. Run `node scripts/process-documents.ts success $doc`. The job should
succeed and the detail should show **Ready for review** and the mock extraction placeholder.
The job still has its original idempotency key. Another worker run on that document should report
**idle**. Verify one job and zero extraction rows with:

```sql
select document_id, count(*), min(idempotency_key)
from public.document_jobs group by document_id;
select count(*) from public.ai_extractions;
```

Select another pending UUID for `$doc` and simulate a crash:

```powershell
$env:DOCUMENT_LEASE_SECONDS = '3'
node scripts/process-documents.ts crash $doc
node scripts/process-documents.ts success $doc
Start-Sleep -Seconds 4
node scripts/process-documents.ts success $doc
```

Expect **lease_left_active**, **idle** while the lease is valid, and **success** after expiration.
Query the job in Studio to confirm two attempts and one job row. To verify real concurrent claims,
an injected finalization rollback, and cleanup of the resulting private object, run the automated
document browser suite. Stop the manual Nuxt server first, then set the disposable test target in
the terminal with the local Supabase variables:

```powershell
$env:DENTALFLOW_E2E_PROJECT = 'dentalflow-ai-documents-manual'
$env:DENTALFLOW_E2E_PORT = '3108'
$env:DENTALFLOW_E2E_INBOX_PORT = '57324'
npm.cmd run test:e2e -- --workers=1 document-storage.spec.ts
node scripts/process-documents.ts cleanup
```

On an abandoned upload, the cleanup command removes eligible objects and their database rows.
Pass a document UUID after `cleanup` to restrict it to a specific record.
With a clean stack it reports zero removals. After testing, stop Nuxt. To discard the walkthrough
fixtures and demo accounts, verify the project is `dentalflow-ai-documents-manual` on loopback port
57321, then run `npx.cmd supabase --workdir .cache/dentalflow-documents-manual stop --no-backup`.
This cleanup applies to the disposable walkthrough stack.

[Supabase Storage operation permissions](https://supabase.com/docs/guides/storage/security/permissions)
and [private file delivery](https://supabase.com/docs/guides/storage/serving/downloads).
