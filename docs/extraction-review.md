# AI extraction and staff review

Use fictional data only. DentalFlow AI is an administrative demo and must not be used for
clinical decisions. Milestone 07 adds extraction to the existing private document workflow.

## Processing and review

1. The patient uploads PDF, JPEG, PNG or UTF-8 text. Milestone 06 stores the signed-in patient's
   clinic-scoped object under a generated path and creates one leased job. The on-demand
   `process-document` Edge Function accepts one service-authenticated invocation per claim.
2. The worker checks the path, MIME type, byte count, SHA-256 and signature. The default worker
   ceiling is 2 MiB, four PDF pages and 4,000 pixels per image dimension. Uploads can be larger
   under the existing 10 MiB cap and receive a terminal processing-limit status. `pdf-lib`
   checks page structure, page count and encryption in the Edge runtime. TXT is decoded locally.
   PDF pages (including scans) and images go to provider-native visual inputs. The deterministic
   mock extracts labeled TXT fixtures and reports all fields missing for other eligible formats.
   Visual field accuracy requires real-provider verification.
3. OpenAI Responses and Claude Messages use official HTTPS interfaces, a token-count preflight,
   strict structured output and no tools. The worker also validates output with Zod, verifies
   verbatim evidence presence in TXT, bounds page references, checks contact/date formats and
   derives missing fields from null values. Staff verify all fields against the original,
   including quotes reported by a visual model. Processing results can contain missing or
   ambiguous data and still enter review.
4. Prompt `intake-admin-v2` and schema `intake-extraction-v1` capture patient name, date of birth,
   phone, email, reason for visit, allergies, medications, and emergency contact name and phone.
   They include missing fields, ambiguous fields, administrative summary and supporting quotes.
   An explicit absence such as “None reported” is a list item. Each quote copies one contiguous
   passage, including when separate source lines support a single field. Source text is untrusted.
   A contradiction is flagged and its field is null. Type/format validation alone does not
   establish accuracy. A worker with the legacy `AI_PROMPT_VERSION=intake-admin-v1` setting runs
   and records the current prompt.
5. Primary success ends routing. Timeout, rate limiting and transient provider errors can retry
   within the worker deadline and then fall back. Invalid output routes to fallback without
   repeating malformed results. A token-limit rejection may try the alternate provider's
   tokenizer. Explicit mock mode uses no provider network calls. A real-mode failure remains a
   failure. Each configured provider needs its own secret. Mock mode requires neither.
6. Completion uses the existing claim attempt as a fence. Postgres commits the job, document,
   immutable original extraction, one linked administrative task and metadata-only audit event
   together. A successful job is `succeeded` and the document and extraction are
   `review_required`. Temporary failures use the existing three-attempt queue and backoff.
   Staff can authorize one final retry when eligible. Legacy mock successes with no extraction
   are requeued by the migration.
7. Staff compare a short-lived signed preview and the output. They can save correction fields,
   request clarification, reject or approve. Approval requires a verified patient name and
   reason for visit. A clarification request leaves a staff task open and records a private
   note. Staff handle follow-up through their existing clinic process. Rejection closes the
   task and shows a generic failed status to the patient. Approval completes the task and shows
   Reviewed to the patient. Patient records and digital intake forms retain their own lifecycle.
   The correction lives separately from the original model output.
8. Review mutations check the verified session and staff membership and require a current
   revision. The database checks the reviewer and tenant again. Authenticated database clients
   can read authorized records through RLS and cannot call the service-only mutation RPC.
   Review history records the reviewer, decision, date and private note. Provider errors use
   fixed codes and credentials, prompts, source text and notes stay out of worker logs.

The default models are GPT-5.4 mini and Claude Haiku 4.5. Change the configured model and its prices
together. Model support and provider data handling are described in the official
[OpenAI model guide](https://developers.openai.com/api/docs/models/gpt-5.4-mini),
[OpenAI file inputs](https://developers.openai.com/api/docs/guides/file-inputs),
[OpenAI token counting](https://developers.openai.com/api/docs/guides/token-counting),
[Claude model guide](https://platform.claude.com/docs/en/models/haiku-4-5/overview),
[Claude PDF guide](https://platform.claude.com/docs/en/build-with-claude/pdf-support),
[Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs),
and [Claude token counting API](https://platform.claude.com/docs/en/api/messages/count_tokens).

## Limits and recorded usage

`.env.example` lists the worker settings. The worker defaults to mock, primary OpenAI and
fallback Claude in real mode. Set fallback to `none` to select just one real provider. Requests
have a 12-second default timeout per count/generation pair and a 55-second processing deadline
inside a 100-second job lease. The Edge runtime has separate resource limits.
See [Supabase Edge Function limits](https://supabase.com/docs/guides/functions/limits).

Postgres reserves estimated maximum spend before each real provider attempt. Reservations cover
one token-count request and at most one generation request each. Budget checks are serialized
across workers and survive retry or deletion. The defaults allow six attempts across a job,
30 per clinic per UTC day, $0.20 per job and $0.50 across the app per UTC day. The worker records
the configured model, provider, fallback, attempt, outcome, elapsed milliseconds, reported token
counts and estimated micro-USD where available. Unknown usage stays null and the reservation
continues to count against the budget. Estimates depend on the configured price and provider
account conditions. Application limits do not guarantee a billing cap. The mock has no paid
usage and no provider usage metadata.

## Endpoints and pages

| Entry point                                                 | Access and result                                                                                                                                |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/documents?clinicId=<uuid>&status=review_required` | Existing paginated staff queue using the clinic and document status.                                                                             |
| `GET /api/documents/<id>/extraction?clinicId=<uuid>`        | Same-clinic staff/admin only. Returns original output, correction, processing metadata and review history.                                       |
| `POST /api/documents/<id>/extraction`                       | Same-clinic staff/admin and same origin. Requires `clinicId`, `revision`, `decision`, complete nullable `correction` and `notes`.                |
| `GET /api/documents/<id>?clinicId=<uuid>`                   | Existing authorized document and job status. A patient gets their own status. Staff see the retry eligibility and sanitized worker failure code. |
| `POST /api/documents/<id>/retry`                            | Existing same-clinic staff/admin retry operation.                                                                                                |
| `POST /functions/v1/process-document`                       | Dedicated worker secret in `x-document-worker-secret`, with body `{}` or `{"documentId":"<uuid>"}`. No signed-in user role can dispatch jobs.    |

## Free local verification in PowerShell, VS Code and the browser

### Start the stack and worker

1. Open the repository in VS Code, start Docker Desktop and run `npm.cmd ci` and
   `npx.cmd --no-install supabase start`. For an existing stack, first preview and then apply the
   local migrations with `npx.cmd --no-install supabase db push --local --dry-run` and
   `npx.cmd --no-install supabase db push --local`. Check the preview target is loopback.
   Use a disposable stack if retaining existing local fixtures. The isolated setup in the
   [document guide](documents.md#independent-powershell-vs-code-studio-and-browser-verification)
   uses its own ports and directory. For extraction add `supabase/functions` and
   `types/database.types.ts` at the same relative paths in that disposable work directory.
2. Configure the regular app `.env` using the local URL and publishable key, with the local
   secret key in `NUXT_DOCUMENT_STORAGE_SECRET`. Leave Nuxt AI credentials blank and use
   `AI_MOCK_MODE=true`. Check `git check-ignore .env .env.worker`.
3. Generate a dedicated worker secret without printing it. Check that `.env.worker` is new
   before executing the example, or preserve any existing settings and rotate the secret
   deliberately. Save the file in the worker project root and keep it ignored.

   ```powershell
   $workerBytes = New-Object byte[] 32
   $workerRng = [Security.Cryptography.RandomNumberGenerator]::Create()
   $workerRng.GetBytes($workerBytes)
   $workerRng.Dispose()
   $workerSecret = [BitConverter]::ToString($workerBytes).Replace('-', '')
   @("DOCUMENT_WORKER_SECRET=$workerSecret", 'AI_MOCK_MODE=true') |
     Set-Content -Path .env.worker -Encoding ascii
   npx.cmd --no-install supabase functions serve process-document --env-file .env.worker
   ```

   The worker should appear at `http://127.0.0.1:54321/functions/v1/process-document`.
   Supabase provides the worker's private database credentials. Use its function environment
   file only for the worker secret, mode, limits, pricing and optional provider credentials.

4. In a second terminal run `npm.cmd run dev`. Open `http://127.0.0.1:3000/login`. If the port is
   in use, keep the existing process and use a configured alternate local app port. Use Studio
   on `http://127.0.0.1:54323` for the standard stack.

### Upload, trigger and review

1. Use the sample contents in [extraction-fixtures.ts](../tests/support/extraction-fixtures.ts).
   Copy each fixture's lines into a temporary `.txt` file in VS Code, one for complete and
   one for ambiguous. For the complete file expect Avery Example, birth date 1990-02-14,
   `avery@example.invalid`, routine cleaning, Latex, None reported and Morgan Example with the
   documented phone. For the ambiguous file expect null phone, null email, an ambiguous phone
   flag and no value invented for the missing fields.
2. Sign in as `patient.a@example.invalid` and open `/patient/documents`. Upload each file and
   expect Queued. In the document detail URL, copy the UUID from the `document` query. The demo
   password for each account is `LocalDemo!` plus
   `20000000-0000-4000-8000-00000000000N`, where N is 1 for `patient.a`, 2 for `staff.a`, 3 for
   `admin.a`, and 5 for `staff.b`. All use the `example.invalid` domain.
3. From a new PowerShell terminal in the worker project, run this command separately for each
   document. Use the worker URL for the stack you started.

   ```powershell
   $workerSecret = ((Get-Content .env.worker | Where-Object {
     $_ -like 'DOCUMENT_WORKER_SECRET=*'
   }) -split '=', 2)[1]
   $documentId = Read-Host 'Fictional document UUID'
   $workerUrl = 'http://127.0.0.1:54321/functions/v1/process-document'
   $body = @{ documentId = $documentId } | ConvertTo-Json -Compress
   Invoke-RestMethod -Uri $workerUrl -Method Post -ContentType 'application/json' -Body $body `
     -Headers @{ 'x-document-worker-secret' = $workerSecret }
   ```

   Expect `review_required` on the first call and `idle` on a repeat. The same request without
   the secret returns 401. Refresh the patient detail to see Awaiting staff review. Try a 3 MiB
   synthetic TXT file to see processing-limit failure with no extraction or stuck job.

4. Open a separate session as `staff.a@example.invalid`. Visit
   `/staff/documents?clinic=10000000-0000-4000-8000-000000000001&review=required`
   or use the **Awaiting review** filter. The Harbor administrator can also use `/admin/documents`.
   Open the complete file, select **Load preview** and expand **Original extraction and evidence**.
   Compare the original with the generated fields and check for **Deterministic mock**. Narrow the
   browser to 375 px and use Tab to move through the labeled fields and review controls.
5. Edit a fictional administrative field, add a review note, select **Approve extraction** and
   confirm. Expect **Approved** and an event under **Review history**. Refresh the patient detail
   to see **Reviewed**. Use the SQL below to confirm the original output is unchanged and compare
   it to the corrected field. Open the ambiguous fixture and test **Request clarification** with
   a note, then test rejection on that fixture. Check status and audit metadata again.
6. As the patient, request the staff extraction GET directly with the Harbor clinic ID and
   expect 403. Sign in as `staff.b@example.invalid` and repeat with the Harbor ID for 403. Use
   Mesa's own clinic ID `10000000-0000-4000-8000-000000000002` for 404. The original file and
   notes remain private.
7. To verify fallback and failure without paid traffic, run
   `npm.cmd run test -- tests/unit/document-extraction.test.ts`. The named mock-injection tests
   exercise malformed primary output, transient retry, timeout, fallback, two-provider failure
   and budget denial. Run `npx.cmd --no-install supabase test db --local` for persisted timeout,
   stale claims, budget reservations and review access. For the browser flow, leave the mock Edge
   Function running, set `$env:DOCUMENT_WORKER_SECRET = $workerSecret` in the test terminal,
   supply your local Supabase URL, publishable and Storage secret environment variables, and run
   `npm.cmd run test:e2e -- --workers=1`. Stop any Nuxt instance on Playwright's port first.
8. Delete the temporary text files after the walkthrough. On a verified disposable local project
   use `npx.cmd --no-install supabase --workdir <disposable-local-directory> stop --no-backup` to
   remove its synthetic test records and Storage objects. Do not run that command on the working
   development project. Automated browser checks remove their own temporary documents.

### Read-only Studio inspection

Run in local Studio's SQL Editor. Replace the example UUID with the fictional document UUID.
The first query should show one succeeded job and one linked extraction. Mock usage columns
should be null. The second query should show one task and each recorded staff review. The third
query returns no provider rows in mock mode and populated spend/outcome fields for any real
provider attempt.

```sql
select d.id, d.processing_status, j.status as job_status, j.attempts, j.failure_code,
       x.id as extraction_id, x.review_status, x.provider, x.model, x.prompt_version,
       x.schema_version, x.processing_ms, x.input_tokens, x.output_tokens,
       x.estimated_cost_micro_usd, x.used_fallback, x.validation_flags,
       x.original_result, x.verified_correction
from documents d
join document_jobs j on j.document_id = d.id
left join ai_extractions x on x.document_job_id = j.id
where d.id = '00000000-0000-4000-8000-000000000001';
```

```sql
select x.id, t.status as task_status, r.decision, r.reviewer_id, r.created_at
from ai_extractions x
left join tasks t on t.extraction_id = x.id
left join extraction_reviews r on r.extraction_id = x.id
where x.document_id = '00000000-0000-4000-8000-000000000001'
order by r.revision;

select action, actor_id, entity_id, created_at
from audit_logs
where entity_id = '00000000-0000-4000-8000-000000000001'
   or entity_id in (
     select id from ai_extractions where document_id = '00000000-0000-4000-8000-000000000001'
   )
order by created_at;
```

```sql
select provider, model, claim_attempt, used_fallback, outcome, duration_ms, input_tokens,
       output_tokens, reserved_micro_usd, estimated_cost_micro_usd
from extraction_usage
where job_id in (
  select id from document_jobs where document_id = '00000000-0000-4000-8000-000000000001'
)
order by created_at;
```

## Separately authorized live-provider smoke tests

Keep routine verification in mock mode. After the owner explicitly approves the smoke-test
budget, create provider keys in the respective provider dashboards and paste them directly into
an ignored local `.env.worker` in VS Code as `OPENAI_API_KEY` and `ANTHROPIC_API_KEY`. Keep
credentials out of the conversation, terminal history, Git and Nuxt public settings. Confirm key
presence privately. Stop the mock function serve command and restart with the same `--env-file`
after each settings change.

- For OpenAI set `AI_MOCK_MODE=false`, `AI_PRIMARY_PROVIDER=openai`,
  `AI_OPENAI_MODEL=gpt-5.4-mini-2026-03-17` and `AI_FALLBACK_PROVIDER=none`. Set
  `AI_MAX_RETRIES=0`, `AI_MAX_CALLS_PER_JOB=1`, `AI_MAX_INPUT_TOKENS=4096` and
  `AI_MAX_OUTPUT_TOKENS=1200`. Use `AI_JOB_BUDGET_MICRO_USD=11000` and
  `AI_DAILY_BUDGET_MICRO_USD=20000` on an isolated stack. Upload a fresh complete TXT fixture and
  invoke its exact UUID once. Review the persisted result and actual usage in Studio.
- For Claude use the same limits, `AI_PRIMARY_PROVIDER=claude` and
  `AI_CLAUDE_MODEL=claude-haiku-4-5-20251001`. Use a second fresh upload and invoke its exact UUID
  once. Use the staff workflow to review its result.
- The two calls permit at most two token-count requests and two generation requests combined.
  At the configured prices and token limits, the estimated maximum inference allocation is
  $0.008472 for OpenAI and $0.010096 for Claude, $0.018568 total. These are estimates, not measured
  billing. Record the actual model, validation result, latency, tokens, estimated cost and review
  outcome. For a failure retain the sanitized code and stop the smoke test for that provider.
- Restore mock mode and stop the disposable project after recording redacted evidence. The user's
  independent walkthrough and the paid smoke tests remain distinct from automated local evidence.
