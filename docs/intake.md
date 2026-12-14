# Digital patient intake

DentalFlow AI accepts fictional demonstration data only. Do not use it for clinical care.
A patient starts intake from a booked visit. Staff review the submitted snapshot and can request
corrections or approve it. The workflow makes no clinical decisions.

## Form and lifecycle

The wizard collects name, date of birth, email, phone, reason for the booked service, dental visits
and procedures, optional allergies, medications and medical history, and an emergency contact.
The visit and service come from the appointment. The final step requires accuracy and synthetic-data
acknowledgments. A new draft can prefill the signed-in user's name, email and valid profile phone.
Reopening a draft uses saved values.

Shared Zod validation accepts incomplete drafts. Supplied values must be valid even in a draft.
Final submission requires all mandatory fields and both acknowledgments. Birth dates must be valid
calendar dates from 1900 through the current UTC date, phone numbers must have 7 to 15 digits,
and free text has field-specific length limits. The API validates every write independently.

| State             | Permitted actions                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No intake         | The owner can start a draft for a scheduled, confirmed or checked-in visit whose end is in the future. Repeated starts return the latest existing version. |
| Draft             | The owner can save or submit. Each successful save advances the revision. Staff cannot see drafts.                                                         |
| Submitted         | Same-clinic staff or administrators can start review, request changes, or approve a complete submission.                                                   |
| Under review      | Same-clinic staff or administrators can request changes or approve.                                                                                        |
| Changes requested | The owner sees the request. The first correction save creates the next draft version. A resubmission gets its own review task.                             |
| Approved          | The form is read-only and remains available to the owner and clinic staff.                                                                                 |

Rescheduling keeps the appointment ID and intake history. An ineligible appointment closes patient
intake writes and prevents new correction requests. Staff can still review submitted records.
Previous versions remain accessible from version history. Staff-only notes have a separate
clinic-scoped read policy. Submission inserts its review task and audit event in the same
transaction. A decision closes that version's task. Audit rows hold clinic, actor, action, intake
ID and timestamp.

The migration preserves the composite appointment foreign key and unique version constraint.
A separate revision detects stale edits. An appointment row lock serializes writes with scheduling
changes. The database checks authorization, validation and transitions inside authenticated RPCs.
RLS governs reads and clients have no direct write privileges. Legacy submitted rows without a
submission timestamp use their original creation timestamp.

## Intake API

Send same-origin JSON for writes and use an authenticated clinic session. GET requests take
`clinicId` as a query parameter. The intake ID identifies a version and `revision` is its current
revision. Mutation responses include `id`. Save and submit also return `revision`. A correction
save can produce a new ID.

| Method and path               | Request and behavior                                                                                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/intake`            | `{ clinicId, appointmentId }` returns the latest form or starts a draft.                                                                                          |
| `GET /api/intake`             | Lists latest visible versions. Supports `status`, `search` by patient name and `page`. Staff see submitted versions.                                              |
| `GET /api/intake/:id`         | Returns the visible version, associated appointment, history and authorized note.                                                                                 |
| `PATCH /api/intake/:id`       | `{ clinicId, revision, form }` saves draft data or starts a correction draft.                                                                                     |
| `POST /api/intake/:id/submit` | `{ clinicId, revision }` submits the saved draft. Repeating the request while it is submitted returns the same version.                                           |
| `POST /api/intake/:id/review` | `{ clinicId, revision, action }` with `start_review`, `request_changes` or `approve`. Corrections require `correction`. Decisions accept an optional `staffNote`. |

Invalid input returns 400 and missing submission fields appear under `data.fields`.
Authentication and scope failures return 401, 403 or 404. Stale revisions and incompatible
appointment or intake state return 409. Unsupported request formats and excess request rates
return 415 and 429 respectively.

## Independent PowerShell, browser and Studio verification

### Set up an isolated local copy

Start Docker Desktop in Linux container mode. Open the repository in VS Code and run these
commands from its PowerShell terminal. If needed run `npm.cmd ci` first. The disposable local stack
uses different ports so the normal development database and app can keep running.

```powershell
$intakeDemo = Join-Path $env:TEMP ('dentalflow-intake-manual-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$intakeSupabase = Join-Path $intakeDemo 'supabase'
New-Item -ItemType Directory -Path $intakeSupabase | Out-Null
Copy-Item -Path supabase/config.jsonc,supabase/seed.sql,supabase/migrations,supabase/templates -Destination $intakeSupabase -Recurse
$intakeConfig = Join-Path $intakeSupabase 'config.jsonc'
$intakeConfigText = [IO.File]::ReadAllText($intakeConfig)
$intakeProject = Split-Path $intakeDemo -Leaf
$intakeConfigText = $intakeConfigText.Replace('"dentalflow-ai"', ('"' + $intakeProject + '"'))
$intakeConfigText = $intakeConfigText.Replace('5432', '5632').Replace('127.0.0.1:3000', '127.0.0.1:3106')
[IO.File]::WriteAllText($intakeConfig, $intakeConfigText)
npx.cmd supabase --workdir $intakeDemo start -x edge-runtime | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The disposable local Supabase stack did not start.' }
$intakeStatus = npx.cmd supabase --workdir $intakeDemo status -o json | Out-String | ConvertFrom-Json
if ($intakeStatus.API_URL -ne 'http://127.0.0.1:56321') { throw 'Expected the isolated loopback API.' }
$env:SUPABASE_URL = $intakeStatus.API_URL
$env:NUXT_PUBLIC_SUPABASE_URL = $intakeStatus.API_URL
$env:NUXT_PUBLIC_SUPABASE_KEY = $intakeStatus.PUBLISHABLE_KEY
$env:NUXT_AI_MOCK_MODE = 'true'
Remove-Variable intakeStatus
npm.cmd run dev -- --port 3106
```

Open the [local application](http://127.0.0.1:3106/login) and
[Supabase Studio](http://127.0.0.1:56323). Use separate browser profiles or browser applications
for patient, staff and unauthorized checks.

| Account        | Email                       | Local fixture password                           |
| -------------- | --------------------------- | ------------------------------------------------ |
| Harbor patient | `patient.a@example.invalid` | `LocalDemo!20000000-0000-4000-8000-000000000001` |
| Harbor staff   | `staff.a@example.invalid`   | `LocalDemo!20000000-0000-4000-8000-000000000002` |
| Harbor admin   | `admin.a@example.invalid`   | `LocalDemo!20000000-0000-4000-8000-000000000003` |
| Mesa patient   | `patient.b@example.invalid` | `LocalDemo!20000000-0000-4000-8000-000000000004` |
| Mesa staff     | `staff.b@example.invalid`   | `LocalDemo!20000000-0000-4000-8000-000000000005` |

### Run the workflow

1. **V05.01.** As the Harbor patient, open `/patient/appointments` or `/patient/intake`. Select
   the confirmed Demo exam on March 12, 2030, or book a new exam on that date through `/patient/book`.
   The appointment displays **Intake · Not started**. Select **Start intake**, verify the prefilled
   name and email, enter `Fictional Juniper` as the name, and select **Save draft**. Reload.
   The name should persist. Return to `/patient/intake` and select **Resume intake draft**.
2. **V05.02.** Select **Next** with birth date and phone empty. Expect field errors on that step.
   For the direct API check, open the patient browser's DevTools Console on `/patient/intake/<id>`
   and run the following. Expect 400 with field names including `birthDate`, `phone` and `fictional`.

   ```js
   const clinicId = '10000000-0000-4000-8000-000000000001'
   const id = location.pathname.split('/').at(-1)
   const record = await fetch('/api/intake/' + id + '?clinicId=' + clinicId).then((r) => r.json())
   const response = await fetch('/api/intake/' + id + '/submit', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ clinicId, revision: record.intake.revision }),
   })
   console.log(response.status, Object.keys((await response.json()).data?.fields ?? {}))
   ```

3. **V05.03.** Fill `1992-05-18`, `202-555-0100`, `Fictional routine visit`,
   `Fictional exam last year`, and emergency contact `Fictional Cypress`, `Sibling`,
   `202-555-0101`. Verify **Previous** and **Next** preserve entries. On **Review and submit**,
   try submitting without acknowledgments and expect field errors. Check both boxes, submit and
   accept the confirmation. Expect **Submitted** and version 1. As Harbor staff, open
   `/staff/intake`, search for `Demo Patient A`, filter by **Submitted** and open the matching
   visit. Verify the appointment, submission date, original version and required-field results.
   The Harbor admin can open the same queue at `/admin/intake`.
4. **V05.04.** Select **Start review** and verify **Under review**. Enter
   `Fictional internal note` and a separate patient-facing request,
   `Clarify the fictional visit reason.` Select **Request changes**. As the patient, reload and
   verify the request is visible and the staff note is absent. Update the reason to
   `Corrected fictional reason`, check both acknowledgments and submit. Expect version 2.
   Refresh the staff queue, open version 2 and approve it. Open version 1 from version history
   and verify the original reason and private note. As the patient, reload version 2 and expect
   **Approved**.
5. **V05.05.** A submitted or approved version opens as a read-only summary. To verify the API,
   use the Console procedure from step 2 with `PATCH`, omit `/submit` from the path, and add
   `form: {}` to the body. Use the revision for the displayed version. Expect 409 and confirm
   the saved snapshot remains intact after reload.
6. **V05.06.** Copy the Harbor intake URL. A signed-out session redirects to `/login`. A Mesa
   patient sees access denied or an unavailable intake. As Mesa staff, open `/staff/intake` and
   verify the Harbor record is absent. Try `/staff/intake/<id>?clinic=<Harbor clinic ID>` and expect
   the access-unavailable page. A direct API GET of that ID with the Harbor clinic ID returns 403.
   With the Mesa clinic ID `10000000-0000-4000-8000-000000000002`, it returns 404.
7. Set a **375 px** viewport in patient DevTools. Tab through fields and buttons, use **Space**
   for acknowledgments and **Enter** to advance. Expect visible focus, labeled controls, focus on
   each new step heading and no horizontal scrolling.
8. To check appointment changes, book a second fictional visit and save a draft. Reschedule and
   verify the same intake ID opens for the updated appointment time. Cancel the visit and open it
   from **Previous appointments**. Expect a readable draft with editing and submission closed.

### Inspect the database and clean up

Run these read-only queries in the isolated Studio SQL Editor. If you booked a new visit, get its
ID from the intake detail response at `appointment.id` and replace the sample appointment ID.
Expect version 1 with `changes_requested` and the original reason, and version 2 with
`approved` and the corrected reason. Both review tasks should be completed. The audit results
contain metadata only. The constraint results show the composite appointment reference and
unique version key.

```sql
select version, revision, status, submitted_at, reviewed_at, appointment_id, clinic_id, patient_id,
       form_data ->> 'visitReason' as fictional_visit_reason
from public.intake_forms
where appointment_id = '70000000-0000-4000-8000-000000000001'
order by version;

select form.version, task.status
from public.intake_forms form
join public.tasks task on task.intake_form_id = form.id and task.clinic_id = form.clinic_id
where form.appointment_id = '70000000-0000-4000-8000-000000000001'
order by form.version;

select audit.actor_id, audit.clinic_id, audit.action, audit.entity_id, audit.created_at
from public.audit_logs audit
join public.intake_forms form on form.id = audit.entity_id and form.clinic_id = audit.clinic_id
where form.appointment_id = '70000000-0000-4000-8000-000000000001'
order by audit.created_at;

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.intake_forms'::regclass
order by conname;
```

When finished, press **Ctrl+C** in the Nuxt terminal. Confirm `$intakeDemo` is the temporary
folder created above, then run `npx.cmd supabase --workdir $intakeDemo stop --no-backup`. This
discards the disposable project's database and manual records. Close the terminal to discard
its local environment overrides.

## Automated verification

Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run test`,
`npm run test:e2e`, `npm run build` and `npx supabase test db` with clean synthetic local fixtures.
If using a separate stack, copy `supabase/tests` into its `supabase` directory, pass that stack's
`--workdir` to the CLI, and set `DENTALFLOW_E2E_PROJECT`, `DENTALFLOW_E2E_PORT` and
`DENTALFLOW_E2E_INBOX_PORT` for Playwright. Its app port must be free and match the local Auth
site URL. The [implementation tracker](implementation-status.md#05--digital-patient-intake)
records automated results and independent project-owner confirmation separately.
