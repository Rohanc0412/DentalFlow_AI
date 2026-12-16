# Local interview demonstration

## Prepared live interview workspace

Start Docker Desktop if needed. From this checkout, run `npx.cmd --no-install supabase start` and
`npm.cmd run dev` if the services are offline, then open <http://127.0.0.1:3000/login>.
The prepared local logins and rehearsal details are in
`%LOCALAPPDATA%\DentalFlowAI-Interview\walkthrough.md`. Keep that file private.

- As the dedicated Harbor email patient, choose **Comprehensive Dental Exam** and **Dr. Maya Patel**.
  Harbor booking windows are available on December 17, 18, and 21. Use December 21 for the main
  walkthrough. If demonstrating booking, rescheduling, and cancellation emails, wait for each
  email before making the next change so the outbox can dispatch the earlier event.
- Ask **Where is the reception desk at Harbor Dental?**, expand **Arrival and check-in**, and open
  the versioned source. Ask about helicopter parking to show how the assistant handles a question
  outside the policy library.
- As Harbor staff, open **Clinic documents** and select **Awaiting review** to inspect
  `interview-intake-openai.txt`. Use the synthetic text file in the private walkthrough folder
  for a fresh upload. Show staff approval or correction separately from the original extraction.
- Open tasks, analytics, and admin activity. Switch to a Mesa account to show clinic-specific
  records and policy answers.

On the prepared workspace, OpenAI handles extraction and embeddings, and Claude handles assistant
answers. The local notification scheduler checks due jobs every 20 seconds while its AWS session
is valid. Only the verified recipient on the deployed Lambda allowlist can receive SES emails.
The inbox is the evidence of receipt. The application records SES acceptance separately.

The remaining walkthrough uses a separate mock stack for repeatable practice and references the
committed seed labels.

Use a dedicated local Supabase stack, fictional records and the mock providers. The [PowerShell setup](local-setup.md) starts Docker and Supabase, configures the three workers, loads base seeds and lists the local identities. On Docker Desktop versions with the CLI plugin, `docker desktop start` starts the engine. You can also start it from the Windows Start menu. Use `docker info` before following the setup.

## Before the interview

- Open separate browser profiles for Harbor patient, Harbor staff, Harbor administrator and optionally Mesa staff. Use the fictional credentials in the [account table](local-setup.md#start-supabase-migrations-and-workers).
- Load `supabase/seed-operations.sql` once in the dedicated stack for existing visits, tasks, a notification failure example and chart data. Fixed IDs keep replays from duplicating those rows.
- Prepare a future Harbor window for **Avery Ellis**, four or five days out, using **Manage services and availability** in `/staff/appointments`. Use 09:00–12:00 clinic time so the example has available slots and future reminder jobs. Choose **Dental exam**.
- Publish the fictional policy below. Prepare a second synthetic upload for a pending-review example if you wish to start the walkthrough from an already populated queue.
- Run the [clinical workflow test](../tests/e2e/clinical-workflow.spec.ts) or the full browser suite before the session. Keep the [CI run](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178602997), [architecture](architecture.md) and [verified results](final-verification.md) bookmarked.

The walkthrough uses `http://127.0.0.1:3000` and the Harbor clinic UUID `10000000-0000-4000-8000-000000000001`. For absolute clinic URLs, append `?clinic=10000000-0000-4000-8000-000000000001` after the paths below. Use ports from your isolated config when they differ.

## Fixtures and worker commands

At `/staff/knowledge`, create the title **Fictional Briar reception**, category `location` and Markdown below. Choose **Ingest policy**, wait for **Ingestion complete**, then choose **Publish policy**. Reuse the published article for repeated demonstrations.

```markdown
# Arrival

The Briar reception desk is beside the fictional blue entrance.
```

Create the synthetic supporting file. The same text is in the [test fixtures](../tests/support/extraction-fixtures.ts).

```powershell
$demoFile = Join-Path $env:TEMP 'fictional-demo-intake.txt'
[IO.File]::WriteAllText($demoFile, @'
Fictional DentalFlow intake. Demo use only.
Patient name: Avery Example
Date of birth: 1990-02-14
Phone: +1 (212) 555-0101
Email: avery@example.invalid
Reason for visit: Schedule a routine cleaning
Allergies: Latex
Medications: None reported
Emergency contact name: Morgan Example
Emergency contact phone: +1 (212) 555-0102
'@)
```

Use the terminal with the worker secrets from setup. Open the uploaded document detail, copy the UUID from the `document` query parameter, and assign it to `$documentId`.

```powershell
$functions = 'http://127.0.0.1:54321/functions/v1'
Invoke-RestMethod -Method Post -Uri "$functions/process-document" `
  -Headers @{ 'x-document-worker-secret' = $env:DOCUMENT_WORKER_SECRET } `
  -ContentType 'application/json' -Body (@{ documentId = $documentId } | ConvertTo-Json -Compress)
Invoke-RestMethod -Method Post -Uri "$functions/dispatch-notifications" `
  -Headers @{ 'x-notification-worker-secret' = $env:NOTIFICATION_WORKER_SECRET } `
  -ContentType 'application/json' -Body '{}'
```

The document response should be `review_required`. Notification dispatch should report provider `mock`; due confirmations can become `accepted` with a mock message ID and no confirmed delivery. The in-app inbox is available from the committed booking even before dispatch.

## Walkthrough and expected outcomes

| Step | Page and action                                                                                                                                                          | Expected observation                                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Open `/`, then `/login` as the Harbor patient                                                                                                                            | Fictional usage notice and patient portal                                                                                                          |
| 2    | Open `/patient/book`, use Dental exam and Avery Ellis, choose the prepared day, **Find times**, select a slot and confirm                                                | New scheduled appointment. Outbox has booking confirmation and, for a sufficiently future date, two reminders                                      |
| 3    | Open `/patient/appointments` and the booked visit's intake link, or use `/patient/intake`                                                                                | Editable intake draft for the visit                                                                                                                |
| 4    | Fill sections using the [synthetic intake example](../tests/support/intake-fixture.ts). Mark both acknowledgments and submit                                             | Submitted version appears in the clinic review queue                                                                                               |
| 5    | Open `/patient/documents`, upload the TXT file and open its detail. Run the document worker command                                                                      | Pending status before work and staff-review state after processing                                                                                 |
| 6    | Open `/patient/assistant`, ask **Where is the Briar reception desk?**, expand the citation and open **Inspect source (version 1)**                                       | Answer cites the policy sentence about the fictional blue entrance. The versioned policy opens                                                     |
| 7    | Ask **What is the clinic's helicopter parking policy?**                                                                                                                  | Insufficient evidence with a staff-assistance path                                                                                                 |
| 8    | Sign in as Harbor staff. Open `/staff/dashboard` and `/staff/appointments`. Select the booked date or open the appointment details link                                  | Scoped visit, intake and pending extraction counts. The overview's schedule is today in clinic time                                                |
| 9    | Open `/staff/intake` and the submitted version. Review or approve it                                                                                                     | Submitted version and staff decision are visible                                                                                                   |
| 10   | At `/staff/documents`, open the synthetic file. Inspect the original, edit **Reason for visit** to `Verified fictional visit`, select **Approve extraction** and confirm | Mock provider, original values and separate verified correction. Staff sees **Review saved.**                                                      |
| 11   | At `/staff/tasks` or `/admin/work-queue`, open the seeded fictional follow-up, set an assignee and move it to In progress                                                | Updated task and revision. Completed tasks disappear from the active queue                                                                         |
| 12   | Run mock dispatch. Open `/patient/notifications`, then view `notification_jobs` in local Studio                                                                          | In-app booking confirmation; due mock acceptance and future reminders are distinct. The seed contains a failure example for `/staff/notifications` |
| 13   | Open `/staff/analytics`, select Appointments and a range containing the booked day; inspect Automation as well                                                           | Clinic-local appointment counts and synthetic operational results. Mock AI cost is excluded from live cost metrics                                 |
| 14   | As Mesa staff, open their patient list and try the Harbor detail under Mesa scope. Show the underlying authorization test                                                | Mesa sees its records. Harbor routes deny access or return scoped 404                                                                              |
| 15   | Open the architecture, CI run and test evidence                                                                                                                          | Explain what executed locally, what used mock adapters and which provider and deployment checks remain deferred                                    |

### Recovery

Refresh the view after worker completion or a missed notification. If a slot disappears, pick an adjacent slot or create a fresh staff availability window. Reuse the policy instead of creating duplicate publications. If the assistant abstains on the demo question, check that version 1 is published and was ingested in mock mode with the same clinic and embedding settings. For repeated dry runs, use another future slot and the existing policy. Rebuild demo data only on a dedicated disposable stack. The [troubleshooting table](local-setup.md#troubleshooting) covers Docker, key and runtime failures.

The local services perform real persistence, Auth, Realtime, SQL retrieval and authorization. Mock model results and mock email transport exercise those application workflows. Optional real AI setup is documented in [extraction](extraction-review.md#separately-authorized-live-provider-smoke-tests) and [assistant](assistant.md#separately-authorized-paid-smoke-test). Use provider secrets only in the private settings and obtain explicit approval before executing paid tests. Changing embedding mode requires compatible reingestion.

## Spoken scripts

### 60-second introduction

“I built DentalFlow AI to explore how dental booking, intake and follow-up could work across several clinics in one system. A patient can book a visit, submit intake and upload a supporting document. Staff can review the intake and decide whether to approve or correct the proposed AI extraction. Patients can also ask administrative questions and open the clinic policy behind each answer. I built the Nuxt and TypeScript portals and APIs, Supabase data and authorization, and the AI and AWS notification integration paths. This local walkthrough uses two fictional clinics and mock AI and email, so the whole demo runs with synthetic data.”

### Three-minute demo

- **0:00–0:45.** Open `/`, sign in to `/patient/book`, choose the prepared appointment and confirm. “The available times come from the clinic schedule. The database protects against two patients booking the same time.”
- **0:45–1:30.** Open the associated `/patient/intake` view, show the draft and submit. Upload the TXT at `/patient/documents` and run the mock processor. “The upload is private and the worker produces a proposed extraction.”
- **1:30–2:15.** Ask the Briar question at `/patient/assistant` and open the citation. “The assistant works with published clinic policies. The citation opens the policy version used.”
- **2:15–3:00.** Open `/staff/dashboard`, then `/staff/documents`, inspect the pending extraction and show staff correction. “Staff can see the original and record a verified decision.”

### Five-minute technical demo

- **0:00–0:50.** Show the [system diagram](architecture.md), then `/patient/book` and the new visit. “Nuxt serves the Vue UI and the TypeScript APIs. The session identifies a user and the clinic membership supplies their role. PostgreSQL applies row policies and treats appointment overlaps as a database constraint.”
- **0:50–1:55.** Open the submitted intake and `/patient/documents`. Run mock extraction. At `/staff/documents`, edit the reason and approve it. “The worker leases a document job. The real integrations have OpenAI and Claude routing with bounded fallback. Staff approval is separate from the original extraction.”
- **1:55–2:50.** Ask the Briar question at `/patient/assistant` and inspect its citation. “Postgres ranks keyword and vector matches in the requested clinic. I fuse the ranks, build a bounded context and validate citations. Missing evidence leads to abstention.”
- **2:50–3:55.** Dispatch mock notifications and open `/patient/notifications`. “Booking writes the outbox in the same transaction. A dispatcher leases due jobs and checks the current appointment revision. The optional Lambda path submits to SES. Mock acceptance is the local outcome.”
- **3:55–5:00.** Open `/staff/dashboard`, show a scoped work item, then show the booking race test and hosted CI run. “The suite checks behavior at unit, SQL, integration and browser layers. This run uses the local database and deterministic providers.”

### Ten-minute detailed demo

- **0:00–1:30.** Start at the fictional notice, then demonstrate booking and `/patient/appointments`. Show the schedule RPC and the half-open exclusion constraint. “The API returns a conflict if another appointment wins the same slot.”
- **1:30–3:00.** Complete intake and upload the TXT. Open the pending row and invoke the protected worker. “Intake has immutable submitted versions. Private file access is short-lived and file processing has expiring, fenced claims.”
- **3:00–4:30.** Open the assistant, ask both questions and open the valid source. Show the policy editor at `/staff/knowledge`. “Publication controls what can be retrieved, and citations identify the current version.”
- **4:30–6:15.** Open the staff dashboard and appointment, approve submitted intake, then correct and approve the extraction. “The review preserves the proposed result and records an attributable staff decision.”
- **6:15–7:15.** Open `/admin/work-queue`, move a follow-up to In progress and view `/staff/analytics`. “These are database-backed metrics for this clinic and date window.”
- **7:15–8:15.** Dispatch mock notifications, open the patient inbox and show outbox state in Studio. Explain stale reminders, retry leases and uncertainty when a send times out.
- **8:15–9:00.** Switch to Mesa staff and show a denied Harbor lookup. Open [RLS and composite references](database-model.md).
- **9:00–10:00.** Open [test and hosted CI evidence](final-verification.md), summarize mock versus live verification and identify benchmarking and hosting as deferred.
