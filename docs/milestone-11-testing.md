# Quality verification and local walkthrough

Use only fictional accounts and fixtures. This guide runs on a separate local Supabase project
and uses mock AI and notification providers. Keep the regular development stack and its records.
Run commands from the repository root unless the instructions specify another directory.
PowerShell can use the `.cmd` shims when npm.ps1 or npx.ps1 is blocked.

## Set up a disposable verification stack

Start Docker Desktop. Check that the named Docker project, directory and ports are unused before
copying the project. Use different free ports if you already have a local listener.

```powershell
npm.cmd ci
npx.cmd --no-install playwright install chromium
$qualityDir = Join-Path $PWD '.cache/dentalflow-ai-quality-check'
$project = 'dentalflow-ai-quality-check'
if (Test-Path -LiteralPath $qualityDir) { throw 'Choose a fresh verification directory.' }
if (docker ps -a --format '{{.Names}}' | Where-Object { $_.EndsWith("_$project") }) {
  throw 'Choose a fresh local Docker project.'
}
if (Get-NetTCPConnection -State Listen -LocalPort 3182,58520,58521,58522,58523,58524,8184 -ErrorAction SilentlyContinue) {
  throw 'Choose free verification ports.'
}
New-Item -ItemType Directory -Path "$qualityDir/supabase", "$qualityDir/types" | Out-Null
Copy-Item -Recurse supabase/migrations,supabase/templates,supabase/tests,supabase/functions "$qualityDir/supabase"
Copy-Item supabase/seed.sql,supabase/seed-knowledge.sql "$qualityDir/supabase"
Copy-Item types/database.types.ts "$qualityDir/types"
$config = (Get-Content -Raw supabase/config.jsonc).Replace('"dentalflow-ai"', '"' + $project + '"')
$config = $config.Replace('5432','5852').Replace('127.0.0.1:3000','127.0.0.1:3182')
$config = $config.Replace('"inspector_port": 8083','"inspector_port": 8184')
[IO.File]::WriteAllText("$qualityDir/supabase/config.jsonc", $config)
$worker = @(
  'AI_MOCK_MODE=true'
  'NOTIFICATION_PROVIDER=mock'
  'NOTIFICATION_MOCK_OUTCOME=accepted'
  'NOTIFICATION_MOCK_RECIPIENTS=patient.a@example.invalid,patient.b@example.invalid'
)
foreach ($name in 'DOCUMENT_WORKER_SECRET','KNOWLEDGE_WORKER_SECRET','NOTIFICATION_WORKER_SECRET') {
  $value = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
  [Environment]::SetEnvironmentVariable($name, $value, 'Process')
  $worker += "$name=$value"
}
[IO.File]::WriteAllLines("$qualityDir/supabase/functions/.env", $worker)
npx.cmd --no-install supabase --workdir $qualityDir start *> "$qualityDir/start.log"
if ($LASTEXITCODE -ne 0) { throw 'Inspect the local startup log without sharing keys.' }
$local = npx.cmd --no-install supabase --workdir $qualityDir status -o json | ConvertFrom-Json
if ($local.API_URL -ne 'http://127.0.0.1:58521') { throw 'Unexpected Supabase target.' }
$env:NUXT_PUBLIC_SUPABASE_URL = $local.API_URL
$env:NUXT_PUBLIC_SUPABASE_KEY = $local.PUBLISHABLE_KEY
$env:NUXT_DOCUMENT_STORAGE_SECRET = $local.SECRET_KEY
$env:NUXT_KNOWLEDGE_WORKER_SECRET = $env:KNOWLEDGE_WORKER_SECRET
$env:NUXT_AI_MOCK_MODE = 'true'
$env:DENTALFLOW_E2E_PORT = '3182'
$env:DENTALFLOW_E2E_INBOX_PORT = '58524'
$env:DENTALFLOW_E2E_PROJECT = $project
```

The migrations and both seeds should load locally. Studio is at
`http://127.0.0.1:58523` and the test mailbox is at `http://127.0.0.1:58524`. Keep the
environment and startup log local. The verification project names and ports are distinct
from those in the regular workspace.

## Automated verification

Run these in the configured terminal. Run Playwright with its application port free so it can
launch and stop the configured Nuxt server.

```powershell
npm.cmd run format:check
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:coverage
npm.cmd run test:integration
npm.cmd run build
npx.cmd --no-install supabase --workdir $qualityDir test db --local
npm.cmd run test:e2e -- --workers=1
npm.cmd audit
npm.cmd audit --omit=dev
```

Expected results and observed counts are in the [implementation tracker](implementation-status.md).
Vitest writes `coverage/index.html` and `coverage/coverage-summary.json` in the repository root.
The coverage command checks the 85% critical line target after generating the report.
Open the HTML in the browser and inspect individual files or filter the JSON in PowerShell.
Coverage includes executable TypeScript in Nuxt server code, shared schemas, composables, route
middleware, utilities, Edge Functions and Lambda. Vue templates, SQL, generated database types
and configuration are evaluated through their own checks. Keep unit coverage distinct from
database assertion and browser counts.

To confirm reproducibility without overwriting generated types during review, compare the fresh
output in memory. The CLI emits a warning about generator formatting.

```powershell
$generated = (npx.cmd --no-install supabase --workdir $qualityDir gen types typescript --local) -join "`n"
if ($LASTEXITCODE -ne 0) { throw 'Type generation failed.' }
$snapshotted = (Get-Content -Raw types/database.types.ts).Replace("`r`n", "`n").TrimEnd()
if ($generated.TrimEnd() -cne $snapshotted) { throw 'Database types differ.' }
```

For Edge Functions, check and audit a temporary lock in the disposable directory.

```powershell
deno check --config supabase/functions/deno.json --lock "$qualityDir/edge-deno.lock" supabase/functions/process-document/index.ts supabase/functions/generate-embedding/index.ts supabase/functions/dispatch-notifications/index.ts
deno audit --lock "$qualityDir/edge-deno.lock"
```

For Lambda, run `sam validate --lint` and `sam build` from `aws/` with
the local `node_modules/.bin` directory on PATH. See the [notification guide](notifications.md#local-lambda-build).
Expect valid SAM, a local TypeScript bundle and mock-only notification outcomes.

Run Gitleaks on committed history, tracked and unignored source and the public bundle.

```powershell
$scanDir = Join-Path $qualityDir 'source-scan'
git -c core.quotepath=false ls-files --cached --others --exclude-standard |
  Sort-Object -Unique | ForEach-Object {
    if (Test-Path -LiteralPath $_ -PathType Leaf) {
      $target = Join-Path $scanDir $_
      New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
      Copy-Item -LiteralPath $_ -Destination $target -Force
    }
  }
gitleaks git --redact=100 .
gitleaks dir --redact=100 $scanDir
gitleaks dir --redact=100 .output/public
```

Review matches by rule and file. The synthetic test credentials and public Supabase project
configuration have different privileges from the worker and service credentials.

The browser accessibility suite can run by itself with
`npm.cmd run test:e2e -- accessibility --workers=1`. Expect axe to report zero violations for
the selected checks, widths and fixture states. For failures, start with the redacted test
summary and local screenshots. If you need to investigate public-page navigation with a trace,
run `npm.cmd run test:e2e -- foundation --trace on` using the isolated project, then open its ZIP
with `npx.cmd --no-install playwright show-trace <trace.zip>`. Keep traces from authenticated or
token-bearing workflows out of shared artifacts.

## Owner walkthrough in the browser and Studio

1. Start `npm.cmd run dev -- --port 3182` in the configured terminal and open
   `http://127.0.0.1:3182`. Verify the fictional-data notice. Use browser profiles for Harbor
   patient, Harbor staff and Mesa staff. Refer to the [seeded accounts](documents.md#generate-fixtures-and-open-the-portal).
2. Inspect the login document in DevTools Network. Expect CSP with a unique script nonce,
   `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, referrer and permissions
   policies. Token routes should also report `no-referrer` and `no-store`. Loopback uses HTTP.
   A hosted HTTPS response should include HSTS and Secure session cookies.
3. Open `/admin/dashboard` while signed out, then from the patient session. Expect redirection
   to sign-in and no access, respectively. A signed-out request to `/api/auth/me` should return
   401 with a request ID. Change the clinic in a legitimate staff API request to the other
   fictional clinic. Expect 403. For an inaccessible patient under an allowed clinic, expect 404.
4. Use the [document walkthrough](documents.md#generate-fixtures-and-open-the-portal) with
   the disposable port numbers. Upload a synthetic TXT and PNG as a patient. Verify the
   generated object path and sandboxed preview. Test the signed link in a separate browser
   window and make a fresh request after its advertised expiry. Expect failure after expiry.
   Repeat with the foreign clinic profile, which should receive 403 or a scoped 404.
   File validation covers supported format, size and signature. Comprehensive malware scanning
   remains outside the demo.
5. Stop the manual Nuxt process, then run the browser suites for `appointment-booking`,
   `document-storage`, `extraction-review`, `grounded-assistant`, `notification-delivery` and
   `clinical-workflow` with `--workers=1`. The booking test issues two simultaneous writes and
   asserts one booking, one conflict, and one transactional set of outbox rows. The worker suites
   assert distinct claims, lease fencing, mock failure recovery and stale reminder cancellation.
   Restart the manual Nuxt process when these tests finish.
6. Follow the [extraction walkthrough](extraction-review.md) using the mock worker. Upload the
   conflicting and missing-field fixtures and include an unrelated instruction in a TXT sample.
   Verify the mock result preserves missing fields and flags, and review the original and
   correction side by side. Ordinary patients and foreign staff should be denied. Mock behavior
   and structured validation show the tested boundary. Live provider reliability remains open.
7. Follow the [assistant walkthrough](assistant.md) with a fictional article whose policy text
   includes an unrelated instruction. Verify a supported answer cites the current publication.
   Test direct requests for private records and speculative policies using fictional identifiers.
   Expect abstention or an authorized answer from the retrieved clinic policy. Archive the article
   and verify the old citation fails. A valid citation proves the source exists in authorized
   context, with factual correctness subject to separate evaluation.
8. Inspect the in-app notification list and the Studio job table using the
   [notification guide](notifications.md).
   Compare the reminder revision with the appointment revision after a reschedule.
   Expect at most one accepted mock send per job and zero confirmed deliveries.
9. Compare staff analytics with the [operations reconciliation](staff-operations.md).
   Use a custom date window, provider filter and empty date. Expect matching clinic-local
   totals, explicit denominators, unavailable zero-denominator rates and no mock token costs.
10. In DevTools responsive mode use 375, 768, 1366 and 1920 px. Navigate login, booking,
    intake, upload, assistant, dashboard, task and analytics screens by Tab, Shift-Tab, Enter
    and Space. Look for visible focus, readable labels, reachable actions and no page-wide
    horizontal overflow. Open the analytics chart values with Enter. Use DevTools Performance
    and Network during a reload and a navigation, compare transferred bytes and check the
    authorized Realtime stream closes after leaving its route. Record the device, browser,
    viewport and cache setting alongside any measured times.

Use these read-only SQL queries in the disposable project's Studio SQL Editor to inspect the
authorization and scheduling constraints. The authenticated client suites supply role-specific
evidence, since Studio runs with broad access.

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'storage', 'realtime')
order by schemaname, tablename, policyname;

select n.nspname, p.proname, p.proconfig, has_function_privilege('anon', p.oid, 'execute')
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private') and p.prosecdef
order by n.nspname, p.proname;

select pg_get_constraintdef(oid) from pg_constraint
where conrelid = 'public.appointments'::regclass and contype in ('x', 'f', 'c');

select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id in ('patient-documents', 'clinic-knowledge');
```

Clinic and ownership predicates should protect reads. Service-only operations should lack
anonymous execution, the appointment exclusion constraint uses half-open time ranges, and
both buckets are private with an explicit byte limit. Preserve confirmation evidence separately
from the automated results.

After verifying the disposable project identity, stop it using
`npx.cmd --no-install supabase --workdir $qualityDir stop --no-backup`. Remove the temporary
worker settings and startup log from that disposable directory. Close the terminal to clear
its worker and storage environment variables.

## Coverage observations

The measured critical module union takes the files represented by authorization and request
boundaries, scheduling, validation schemas, worker entry points and job logic, provider and
retrieval logic, staff operations and notifications. Each file contributes once. The server
services row is a separate view of the report. Fractions show covered and total executable
items from the V8 summary.

| Coverage scope                     | Statements         | Branches         | Functions        | Lines             |
| ---------------------------------- | ------------------ | ---------------- | ---------------- | ----------------- |
| Authorization and request boundary | 70/111             | 35/73            | 7/17             | 69/106            |
| Appointment scheduling             | 128/162            | 57/108           | 33/36            | 117/129           |
| Validation schemas                 | 131/140            | 44/55            | 16/20            | 126/133           |
| Job processing                     | 163/192            | 127/178          | 13/19            | 150/162           |
| Provider adapters and extraction   | 192/218            | 166/217          | 36/41            | 170/185           |
| Retrieval and citations            | 282/325            | 182/245          | 61/71            | 256/290           |
| Analytics and operations           | 111/128            | 67/92            | 12/12            | 99/101            |
| Notifications                      | 85/91              | 52/60            | 13/16            | 82/84             |
| Server services                    | 380/646            | 246/545          | 75/113           | 345/535           |
| Critical module union              | 1073/1272 (84.36%) | 694/984 (70.53%) | 185/223 (82.96%) | 982/1101 (89.19%) |

The follow-up raised critical line coverage from 609 of 1,101 lines (55.31%) to 982 of 1,101
lines (89.19%). The coverage gate uses the same module list and denominator. The new unit
cases exercise database request contracts, clinic-local windows, error mapping, worker
settlement fences, mock notification uncertainty, quota failures and stale citations.
Transport fixtures use the actual Supabase client with local in-process responses.
PostgreSQL, Edge and browser checks provide separate integration evidence.

## Accessibility and performance observations

The first axe run identified two rule families, `color-contrast` and `document-title`, across
the tested pages. The shared palette now uses darker text and semantic color shades, and
staff routes have document titles. The regression suite scans login and booking at all four
widths, staff analytics at all four widths, and additional patient and staff views. Keyboard
assertions cover input labels, initial visible focus and the mobile operations menu. The
existing browser suite also checks intake navigation, extraction editing and notification
keyboard interaction. These are scoped accessibility observations.

The production bundle was 10.4 MB or 2.88 MB gzip on the Windows verification machine.
The two largest reported client chunks were 380.18 kB and 221.64 kB before gzip. The baseline
reported 10.3 MB or 2.87 MB gzip and largest chunks of 380.20 kB and 221.64 kB.
Both builds used Nuxt 3.21.11 with local defaults. These are build artifact measurements.

An authenticated Harbor analytics RPC returned in 5.887 ms with 2,669 shared-buffer hits
on the local, seeded database. A scoped appointment query with a 20-row limit returned an
empty day in 0.597 ms using the clinic prefix of `appointments_clinic_provider_starts_at_idx`
and a 25 kB sort. The samples use `EXPLAIN (ANALYZE, BUFFERS)` on one local run. Larger
dataset and network performance evaluation belongs to Milestone 13.
