# DentalFlow AI

DentalFlow AI is a synthetic dental operations demo. Milestone 01 provides a Nuxt 3 and Vue
foundation, strict TypeScript, a local Supabase stack and test tooling. Use fictional data only.
Milestone 02 adds the clinic database model and repeatable local fixtures. See the
[database model and verification guide](docs/database-model.md) for the ER diagrams, Studio checks,
and database tests.
Milestone 03 adds authentication and clinic-specific access. See the
[authentication guide](docs/authentication.md) for the demo accounts, local email inbox, permission
matrix, and verification procedures.
Milestone 04 adds patient booking, a clinic schedule, provider availability, and live appointment
updates. See the [appointment scheduling guide](docs/appointments.md) for setup, API contracts,
and browser and Studio checks.
Milestone 05 adds digital patient intake drafts, versioned submissions and a clinic review queue.
See the [intake guide](docs/intake.md) for the API, lifecycle and local verification walkthrough.
Milestone 06 adds private synthetic documents, leased mock processing and an authorized staff
preview. See the [document guide](docs/documents.md) for local configuration and verification.
Milestone 07 adds the document extraction Edge Function and staff correction and approval.
See the [extraction and review guide](docs/extraction-review.md) for mock worker setup, Studio
queries and the separately authorized live-provider procedure.
Milestone 09 adds a transactional notification outbox, a patient inbox, local mock dispatch
and a SAM-built SES sender. See the [notification guide](docs/notifications.md) for setup and
the local and approval-gated AWS walkthroughs.

## Continuous integration

The [CI workflow](.github/workflows/ci.yml) checks formatting, types, tests, coverage, security,
the production build, local Supabase, Chromium, Edge Functions and Lambda packaging. The
[CI guide](docs/ci-cd.md) covers Windows verification, GitHub checks and artifacts. See the
[implementation tracker](docs/implementation-status.md#12--github-actions-cicd) for the current
results. [Cloud deployment preparation](docs/deployment-preparation.md) is documented for
Milestone 14.

## Local setup from a fresh clone

1. Install Node.js 22 (22.13 or newer within that release line) or Node.js 24, npm, Git,
   Docker Desktop in Linux container mode, and VS Code. CI pins the verified Node.js 24 version
   in `.node-version`.
   Launch Docker Desktop and wait until `docker version` reports a server.
2. From the repository root, install the locked dependencies, then start the local Supabase project.

   ```sh
   npm ci
   npx supabase start
   npx supabase status
   ```

   Initial setup can take several minutes while Docker pulls the images. The project configuration
   is already committed. Run these commands against the local Docker stack and keep it running
   while developing and testing. For an existing local stack, preview pending migrations with
   `npx supabase db push --local --dry-run`, then apply them with `npx supabase db push --local`.

3. Copy `.env.example` to `.env` and set `SUPABASE_URL` and `SUPABASE_KEY` to the local **Project
   URL** and **Publishable** key shown by `npx supabase status`. A legacy local anon key is also
   accepted. Leave the AI provider keys and AWS function blank, and keep `AI_MOCK_MODE=true`.
   Local development uses no paid credentials. If the CLI outputs JSON, the public fields are
   `API_URL` and `PUBLISHABLE_KEY`. Share only the public URL or redacted output when recording
   verification evidence.

   ```powershell
   Copy-Item .env.example .env
   ```

   On macOS or Linux, run `cp .env.example .env`. The installed Nuxt module also accepts
   `NUXT_PUBLIC_SUPABASE_URL` and `NUXT_PUBLIC_SUPABASE_KEY`. Use those names when injecting settings
   into a built server. Keep privileged keys out of these public settings. Never commit `.env`.

4. Run `npm run dev` and open <http://127.0.0.1:3000>. The page displays the product name and the
   fictional-data notice. The Supabase status output shows the local Studio URL.

On Windows PowerShell, use `npm.cmd` and `npx.cmd` in place of `npm` and `npx` if PowerShell blocks
their `.ps1` shims. To free the project ports after development, run `npx supabase stop`.

## Verification

```sh
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npx supabase test db
```

Stop any manually started Nuxt server on Playwright's configured port before running the browser
suite. Playwright starts its own instance on port 3000 by default. Set the local
`NUXT_DOCUMENT_STORAGE_SECRET` for the document browser tests and start the mock Edge Function
with a matching `DOCUMENT_WORKER_SECRET` in the Playwright terminal. Follow the
[mock worker setup](docs/extraction-review.md#start-the-stack-and-worker). The unit tests exercise
runtime configuration and provider contracts without external services.
Use `npm run format` to format supported files.

The patient clinic assistant and staff knowledge management use a second mock Edge Function.
Follow the [assistant setup and verification guide](docs/assistant.md) to configure
`generate-embedding`, index the fictional catalog, and run the retrieval evaluation. Also serve
`dispatch-notifications` in mock mode and set its dedicated `NOTIFICATION_WORKER_SECRET` in
the Playwright terminal as described in the [notification guide](docs/notifications.md).

For the staff dashboard, open `/staff/dashboard` or `/admin/dashboard` with a seeded clinic
account. The [staff operations guide](docs/staff-operations.md) covers clinic workflows, metric
definitions, optional local data, and the independent browser and Studio walkthrough.

Run `npm run test:coverage` for the Vitest report in `coverage/index.html` and the 85% critical
line gate. Run
`npm run test:integration` with the dedicated local Supabase URL and publishable key to
exercise real Auth, PostgREST and Storage. The [Milestone 11 walkthrough](docs/milestone-11-testing.md)
includes disposable stack setup, browser and Studio checks, and the full verification commands.

To verify that the built app starts, run `npm run preview -- --port 3107` after the build and open
<http://127.0.0.1:3107>. The preview uses the local Supabase settings from `.env`.

## Runtime settings

The Nuxt app uses a public Supabase URL and publishable key. Nuxt's private settings are separate
from extraction worker credentials. The extraction Edge Function reads `OPENAI_API_KEY` and
`ANTHROPIC_API_KEY` from its own secret store when real mode is explicitly enabled. The default
mock mode allows startup and extraction without paid credentials.
With a hosted Supabase URL, set `NUXT_ALLOW_HOSTED_AI_MOCKS=true` to opt in to mock AI,
or explicitly configure live mode. Hosted Edge Functions require `AI_MOCK_MODE` for
extraction and embedding and `NOTIFICATION_PROVIDER` for dispatch.
Supabase identifies hosted invocations through its deployment environment.
[Supabase Edge Function environment variables](https://supabase.com/docs/guides/functions/secrets#default-secrets).

| Setting                                             | Purpose                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `SUPABASE_URL`, `SUPABASE_KEY`                      | Local API URL and publishable key. The `NUXT_PUBLIC_` names described above take precedence.                             |
| `AI_MOCK_MODE`                                      | Defaults to `true`. `NUXT_AI_MOCK_MODE` is the runtime override. Disabling mock mode requires both AI keys.              |
| `OPENAI_EMBEDDING_MODEL`                            | Defaults to `text-embedding-3-small`. `NUXT_OPENAI_EMBEDDING_MODEL` is the runtime override.                             |
| `NUXT_OPENAI_API_KEY`, `NUXT_ANTHROPIC_API_KEY`     | Private settings for opt-in live assistant providers.                                                                    |
| `NUXT_AWS_REGION`, `NUXT_AWS_NOTIFICATION_FUNCTION` | Reserved private Nuxt settings from the foundation. The notification Edge Function reads its own dedicated AWS settings. |

Set `NUXT_DOCUMENT_STORAGE_SECRET` to the local Supabase secret for document uploads, signing and
mock processing. `NUXT_DOCUMENT_LINK_SECONDS` defaults to 60 and accepts values from 1 to 120.

[Nuxt Supabase configuration](https://supabase.nuxtjs.org/getting-started/introduction) ·
[Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) ·
[Implementation status](docs/implementation-status.md)
