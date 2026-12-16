# Local setup on Windows PowerShell

Allow Docker Desktop to start its Linux engine. Install Git, Node 24.18.0 from the Node.js distribution or your version manager and its bundled npm, and Docker Desktop. The manifest supports Node 22.13+ on the 22 line and Node 24. The repository locks Supabase CLI, Playwright and Nuxt 3 through npm. Deno 2.9.9, Gitleaks 8.30.1 and SAM CLI 1.175.0 are optional for the corresponding quality checks.

```powershell
node --version
npm --version
git --version
docker info --format '{{.ServerVersion}}'
git clone https://github.com/Rohanc0412/DentalFlow_AI.git
Set-Location DentalFlow_AI
npm ci
npm ls nuxt
npx --no-install supabase --version
Copy-Item .env.example .env
```

Use the commands in a fresh clone. If execution policy selects and blocks `npm.ps1` or `npx.ps1`, substitute `npm.cmd` or `npx.cmd` throughout. Nuxt may warn about missing Supabase variables during the initial `npm ci` prepare step. Configure them before starting the app.

Use the Windows installers and restart PowerShell so it picks up the installed commands.
[Git for Windows](https://git-scm.com/install/windows) ·
[Node.js downloads](https://nodejs.org/en/download) ·
[Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/)

## Start Supabase, migrations and workers

The committed `supabase/config.jsonc` is already initialized. Before starting a fresh stack, create the ignored worker file with dedicated local secrets.

```powershell
$workerSettings = @(
  'AI_MOCK_MODE=true'
  'NOTIFICATION_PROVIDER=mock'
  'NOTIFICATION_MOCK_OUTCOME=accepted'
  'NOTIFICATION_MOCK_RECIPIENTS=patient.a@example.invalid,patient.b@example.invalid'
)
foreach ($name in 'DOCUMENT_WORKER_SECRET','KNOWLEDGE_WORKER_SECRET','NOTIFICATION_WORKER_SECRET') {
  $value = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
  [Environment]::SetEnvironmentVariable($name, $value, 'Process')
  $workerSettings += "$name=$value"
}
[IO.File]::WriteAllLines((Join-Path $PWD 'supabase/functions/.env'), $workerSettings)
npx --no-install supabase start
$local = npx --no-install supabase status -o json | ConvertFrom-Json
if ($local.API_URL -ne 'http://127.0.0.1:54321') { throw 'Unexpected local API URL.' }
```

Fresh startup replays all migrations and runs `seed.sql` and `seed-knowledge.sql`. The local Edge runtime serves `process-document`, `generate-embedding` and `dispatch-notifications` with the worker file. Studio uses <http://127.0.0.1:54323> and Auth confirmation and recovery messages go to <http://127.0.0.1:54324>. If the runtime needs an explicit reload after environment edits, run `npx --no-install supabase functions serve --env-file supabase/functions/.env` in its own terminal and keep it open. Where Studio is unavailable, local verification can use `supabase start -x studio` and read-only Docker SQL queries.

Set values in your private, ignored `.env` to persist them, or use process variables for the current terminal.

```powershell
$env:NUXT_PUBLIC_SUPABASE_URL = $local.API_URL
$env:NUXT_PUBLIC_SUPABASE_KEY = $local.PUBLISHABLE_KEY
$env:NUXT_DOCUMENT_STORAGE_SECRET = $local.SECRET_KEY
$env:NUXT_KNOWLEDGE_WORKER_SECRET = $env:KNOWLEDGE_WORKER_SECRET
$env:NUXT_AI_MOCK_MODE = 'true'
npm run dev
```

Open <http://127.0.0.1:3000/login>. Sign in using the corresponding suffix appended to `LocalDemo!20000000-0000-4000-8000-00000000000`. These are public fixture identities for a loopback stack.

| Clinic                  | Role          | Account                   | Suffix |
| ----------------------- | ------------- | ------------------------- | ------ |
| Fictional Harbor Dental | Patient       | patient.a@example.invalid | 1      |
| Fictional Harbor Dental | Staff         | staff.a@example.invalid   | 2      |
| Fictional Harbor Dental | Administrator | admin.a@example.invalid   | 3      |
| Fictional Mesa Dental   | Patient       | patient.b@example.invalid | 4      |
| Fictional Mesa Dental   | Staff         | staff.b@example.invalid   | 5      |
| Fictional Mesa Dental   | Administrator | admin.b@example.invalid   | 6      |

The base seeds supply accounts, providers, services, time windows and published policy fixtures. For a dedicated interview stack, load the optional fixed-ID operations seed once before the demo. Replays keep existing samples, including their original dates. Load only after confirming the Docker container belongs to your isolated demo stack.

```powershell
Get-Content -Raw supabase/seed-operations.sql |
  docker exec -i supabase_db_dentalflow-ai psql -U postgres -v ON_ERROR_STOP=1 -q
```

Use the actual local container name when you change the project ID. The [demo guide](demo-guide.md) creates an additional visit, intake, extracted file and notification records in the application and provides authenticated worker commands.

## Enable OpenAI and Claude locally

Use fictional files and policies. Live verification requires approval. Enter the provider API keys
directly in the ignored files and keep the existing local Supabase settings and worker secrets.
Use a disposable stack for development tests and keep the interview database for its prepared fixtures.

| File                      | Settings                                                                   |
| ------------------------- | -------------------------------------------------------------------------- |
| `.env`                    | `NUXT_AI_MOCK_MODE=false`, `NUXT_OPENAI_API_KEY`, `NUXT_ANTHROPIC_API_KEY` |
| `supabase/functions/.env` | `AI_MOCK_MODE=false`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`                |

OpenAI GPT handles generation first and Claude handles eligible failures by default in both
workflows. To select Claude first, set `NUXT_ASSISTANT_PRIMARY_PROVIDER=claude` and
`NUXT_ASSISTANT_FALLBACK_PROVIDER=openai` in `.env`, and set `AI_PRIMARY_PROVIDER=claude` and
`AI_FALLBACK_PROVIDER=openai` in the worker file. The assistant uses OpenAI for embeddings with
either answer provider. Set `NUXT_OPENAI_EMBEDDING_MODEL` in `.env` and `OPENAI_EMBEDDING_MODEL`
in the worker file to the same model, or use the default `text-embedding-3-small` in both.

Restart Nuxt and reload the Edge runtime with the `functions serve` command above. For an existing
local database, check `npx.cmd --no-install supabase db push --local --dry-run` and apply any pending
migrations to the verified loopback target with `npx.cmd --no-install supabase db push --local`.
Ingest and publish a fictional policy with live embeddings before testing `/patient/assistant`. For
extraction, submit a fresh fictional upload and run `process-document` before opening the
result in `/staff/documents`. Use the bounded [extraction smoke test](extraction-review.md#separately-authorized-live-provider-smoke-tests)
and [assistant smoke test](assistant.md#separately-authorized-paid-smoke-test) to verify each
provider separately and see its model and usage in local Studio.

After setup, the ignored files retain the settings across restarts. Start Docker Desktop, run
`npx.cmd --no-install supabase start` and `npm.cmd run dev` from this checkout, then open the local
app. Keep indexed policies in the local database so the assistant has sources after restarting.

## Test the application

For the write-heavy browser tests, dedicate a local stack and keep the manual Nuxt port free. If the regular stack holds data, follow the [disposable stack instructions](milestone-11-testing.md#set-up-a-disposable-verification-stack) for alternate project and ports. Use `DENTALFLOW_E2E_PORT`, `DENTALFLOW_E2E_INBOX_PORT` and `DENTALFLOW_E2E_PROJECT` consistently with that configuration and the real Docker project. Load the same worker secrets into the terminal that starts Playwright. Run typecheck, build and Playwright sequentially because Nuxt generates shared files in `.nuxt`.

```powershell
npx --no-install playwright install chromium
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:coverage
npx --no-install supabase test db
npm run db:types:check
npm run test:integration
npm run test:e2e
npm run build
npm audit
npm audit --omit=dev --audit-level=high
```

The full browser suite includes axe checks. Use `npm run test:e2e -- accessibility` for the scoped accessibility run. Use the Edge commands from [CI](../.github/workflows/ci.yml) in `supabase/functions`, and run the [Gitleaks procedure](milestone-11-testing.md#automated-verification). Use a separate clean copy for [SAM validation and packaging](notifications.md#local-lambda-build) because the SAM npm builder can reinstall dependencies. AWS credentials and deployed resources are unnecessary for this build.

## Configuration reference

Set secrets only in `.env` for Nuxt and `supabase/functions/.env` for Edge. The tables use numeric strings for environment numbers and `true` or `false` for booleans. Supabase injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into Edge. The latter is privileged. Public Nuxt configuration contains the Supabase URL and publishable key.

| Nuxt variable                                                                                                                                                                | Use and format                                                                                                  | Required / sensitive                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `SUPABASE_URL`, `NUXT_PUBLIC_SUPABASE_URL`                                                                                                                                   | Local HTTP API URL. The Nuxt-prefixed value takes precedence                                                    | Required in all modes / public           |
| `SUPABASE_KEY`, `NUXT_PUBLIC_SUPABASE_KEY`                                                                                                                                   | Local publishable key. The Nuxt-prefixed value takes precedence                                                 | Required in all modes / public           |
| `NUXT_DOCUMENT_STORAGE_SECRET`                                                                                                                                               | Local Supabase secret key for uploads and signing                                                               | Required for file workflows / privileged |
| `NUXT_DOCUMENT_LINK_SECONDS`                                                                                                                                                 | Signed link TTL in seconds, 1–120, default 60                                                                   | Optional / public policy                 |
| `NUXT_KNOWLEDGE_WORKER_SECRET`                                                                                                                                               | Random string matching the Edge ingestion secret                                                                | Required for ingestion / secret          |
| `AI_MOCK_MODE`, `NUXT_AI_MOCK_MODE`                                                                                                                                          | Set `true` for deterministic assistant and embeddings. Nuxt override takes precedence                           | Live by default / private config         |
| `NUXT_ALLOW_HOSTED_AI_MOCKS`                                                                                                                                                 | Explicit hosted mock mode opt-in                                                                                | Optional, false / private config         |
| `NUXT_OPENAI_API_KEY`, `NUXT_ANTHROPIC_API_KEY`                                                                                                                              | Provider-issued keys for live answer routing and OpenAI query embeddings                                        | Live only / secret                       |
| `OPENAI_EMBEDDING_MODEL`, `NUXT_OPENAI_EMBEDDING_MODEL`                                                                                                                      | Model ID, default `text-embedding-3-small` with 1,536 dimensions. Match Edge and reingest on mode/model changes | Optional for live / private config       |
| `NUXT_ASSISTANT_PRIMARY_PROVIDER`, `NUXT_ASSISTANT_FALLBACK_PROVIDER`                                                                                                        | `openai` and `claude` provider order                                                                            | Optional for live / private config       |
| `NUXT_ASSISTANT_OPENAI_MODEL`, `NUXT_ASSISTANT_CLAUDE_MODEL`                                                                                                                 | Provider model IDs                                                                                              | Optional for live / private config       |
| `NUXT_ASSISTANT_OPENAI_INPUT_PER_MILLION`, `NUXT_ASSISTANT_OPENAI_OUTPUT_PER_MILLION`, `NUXT_ASSISTANT_CLAUDE_INPUT_PER_MILLION`, `NUXT_ASSISTANT_CLAUDE_OUTPUT_PER_MILLION` | Decimal USD estimates per million tokens                                                                        | Optional for live / private config       |
| `NUXT_ASSISTANT_REQUESTS_PER_MINUTE`, `NUXT_ASSISTANT_MINIMUM_SIMILARITY`, `NUXT_ASSISTANT_DAILY_BUDGET_MICRO_USD`                                                           | Request count, decimal similarity threshold and estimated integer daily budget                                  | Optional bounds / private config         |
| `NUXT_AWS_REGION`, `NUXT_AWS_NOTIFICATION_FUNCTION`                                                                                                                          | Reserved Nuxt region and function settings. The dispatch worker reads its own AWS settings                      | Optional / private config                |

| Edge variable                                                                                                                                                    | Use and format                                                                                  | Required / sensitive                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `DOCUMENT_WORKER_SECRET`, `KNOWLEDGE_WORKER_SECRET`, `NOTIFICATION_WORKER_SECRET`                                                                                | Three distinct random strings, one per worker                                                   | Required for invoked worker / secret              |
| `AI_MOCK_MODE`                                                                                                                                                   | Mock extraction and ingestion when true                                                         | Set true for mock testing / private config        |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`                                                                                                                            | Provider-issued keys for live extraction and OpenAI document embeddings                         | Live only / secret                                |
| `OPENAI_EMBEDDING_MODEL`, `ASSISTANT_DAILY_BUDGET_MICRO_USD`                                                                                                     | Embedding model ID and ingestion budget as an integer in micro-USD                              | Optional / private config                         |
| `AI_PRIMARY_PROVIDER`, `AI_FALLBACK_PROVIDER`, `AI_OPENAI_MODEL`, `AI_CLAUDE_MODEL`, `AI_PROMPT_VERSION`                                                         | Extraction routing, model IDs and prompt version identifier                                     | Optional / private config                         |
| `AI_MAX_INPUT_TOKENS`, `AI_MAX_OUTPUT_TOKENS`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_MAX_CALLS_PER_JOB`                                                 | Integer bounds for provider use and time                                                        | Optional / private config                         |
| `AI_MAX_DOCUMENT_BYTES`, `AI_MAX_DOCUMENT_PAGES`                                                                                                                 | Integer file preparation limits                                                                 | Optional / private config                         |
| `AI_JOB_BUDGET_MICRO_USD`, `AI_DAILY_BUDGET_MICRO_USD`, `AI_CLINIC_DAILY_CALLS`                                                                                  | Integer estimated budget and count caps                                                         | Optional / private config                         |
| `AI_OPENAI_INPUT_PER_MILLION`, `AI_OPENAI_OUTPUT_PER_MILLION`, `AI_CLAUDE_INPUT_PER_MILLION`, `AI_CLAUDE_OUTPUT_PER_MILLION`                                     | Decimal USD estimates for extraction                                                            | Optional for live / private config                |
| `NOTIFICATION_PROVIDER`, `NOTIFICATION_MOCK_OUTCOME`, `NOTIFICATION_MOCK_RECIPIENTS`                                                                             | `mock` or `ses`, a mock outcome such as `accepted`, and a CSV of permitted fictional recipients | Set explicit mock values locally / private config |
| `NOTIFICATION_BATCH_SIZE`                                                                                                                                        | Integer claim batch, 1–3, default 3                                                             | Optional in both modes / private config           |
| `AWS_NOTIFICATION_REGION`, `AWS_NOTIFICATION_FUNCTION`, `AWS_NOTIFICATION_ACCESS_KEY_ID`, `AWS_NOTIFICATION_SECRET_ACCESS_KEY`, `AWS_NOTIFICATION_SESSION_TOKEN` | AWS region, Lambda function ARN, scoped AWS credentials and optional temporary token            | SES transport only / credentials secret           |

Use the SAM template and [notification configuration](notifications.md#separate-aws-sandbox-verification-after-explicit-approval) for Lambda parameters and hosted-only settings. Real AI and email paths require separate authorization. The [deployment preparation notes](deployment-preparation.md) cover future hosted configuration.

## Troubleshooting

| Symptom                                                | Check                                                                                                                                                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker unavailable                                     | Start Docker Desktop and wait for `docker info` to show a Linux server.                                                                                                                       |
| Port is taken                                          | Check `Get-NetTCPConnection -State Listen`. Use the disposable config with its own Supabase, inspector, Auth callback and app ports.                                                          |
| Supabase startup or migrations fail                    | Look at container health and the first failing migration in local CLI output. Replay in a fresh isolated project. Only reset a confirmed disposable local database.                           |
| Nuxt reports missing variables                         | Check the current terminal and ignored `.env`. Use the same local URL and publishable key, plus the private key for document operations. Restart after changes.                               |
| Login or recovery fails                                | Use the correct seed and clinic. Inspect the local mailbox, exact loopback origin and redirect configuration.                                                                                 |
| Edge functions return 401/503                          | Verify the three header names and matched secrets, then reload the Edge runtime. Check the function logs without printing credentials.                                                        |
| Assistant lacks evidence or embeddings fail            | Keep both runtimes in mock mode and use mock policy vectors, or reingest after deliberately switching embedding models. Check the matched knowledge secret and allow a quota window to clear. |
| Playwright cannot start or a navigation is interrupted | Install Chromium, free the configured app port, and run after typecheck/build finish. Check all browser runner variables point to the intended disposable stack.                              |
