# DentalFlow AI implementation status

**Updated 2026-12-13.** Milestones 01–12 are complete for the approved local portfolio scope.
Milestone 12 has local and GitHub-hosted CI verification. Milestone 11 closed with an owner-approved
exception for five moderate dependency findings. Milestones 13 and 14 are intentionally deferred.
Milestone 15 is a local handoff checkpoint.

The milestone PDFs and [shared coding standards](CODING_STANDARDS.md) define the verification and
approval gates. The records below preserve the historical outcomes, approvals and explicit
Milestone 15 scope exception.

## Live AI provider follow-up on 2026-12-15

The owner requested live OpenAI and Claude support for the existing Milestone 07 extraction and
Milestone 08 assistant workflows. On `milestone-07/live-ai-providers`, the shared extraction
adapter omits JSON Schema integer bounds rejected by Claude and keeps the runtime page check.
The assistant sends a schema compatible with both providers, prompts for at most four evidence
quotes, and enforces the limit and citation checks in the application. It records prompt
version `grounded-policy-v2`. Both workflows retain OpenAI as the default primary and Claude
as the default fallback. The [live setup guide](local-setup.md#enable-openai-and-claude-locally)
documents private credentials and distinct Nuxt and Edge settings.

Changed files are `.env.example`, `README.md`, `docs/local-setup.md`,
`docs/implementation-status.md`, `server/services/grounded-answer.service.ts`,
`supabase/functions/_shared/http-ai.provider.ts`, `tests/unit/document-extraction.test.ts`, and
`tests/unit/grounded-assistant.test.ts`.

| Check | Status | Evidence |
| --- | --- | --- |
| V07.01, V07.02 | PASS | `extraction-review.spec.ts` verified that complete and ambiguous fictional TXT uploads reached review with the expected fields and flags using the local mock worker. |
| V07.03 | PASS | `document-extraction.test.ts` passed the injected failure, timeout and fallback cases. Mock HTTP assertions verified both generation and token-count URLs, the shared payload and the nullable integer schema sent to both APIs. |
| V07.04, V07.05 | PASS | Playwright verified one concurrent completion and an idle duplicate, one mock PDF extraction and oversized TXT rejection. Vitest and pgTAP passed file validation and stale lease checks. |
| V07.06, V07.07 | PASS | Playwright and pgTAP verified staff approval with preserved original data, denied unauthorized worker/review calls and checked tenant isolation. |
| V07.08, M08.L | PASS | OpenAI passed after replacing its key. Claude passed after the extraction and answer corrections documented below. See the historical failures and later retests for the scope of each run. |
| V08.01, V08.02 | PASS | `grounded-assistant.spec.ts` checked 1,536-dimensional ingestion, an expected 503 from a failed mock ingestion and successful retry. pgTAP passed atomic ingestion settlement checks. |
| V08.03, V08.04 | PASS | Browser and unit cases passed rendered citations and current evidence validation. Browser and pgTAP denied unpublished or cross-clinic access. Vitest verified equivalent fallback prompts and rejected over-limit evidence. |
| V08.05, V08.06 | PASS | Browser and unit checks passed for urgent, clinical and unsupported questions and for instruction-like policy content. The mock evaluation abstained on all eight negative labels. |
| V08.07 | PASS | `npm.cmd run assistant:evaluate -- --verbose` evaluated 29 positive labels per clinic and returned all and only labeled sources for all 58. Mock Recall@8 was 0.9310 keyword and 1.0000 vector and hybrid for both clinics. Hybrid MRR@8 was 0.9425 for Harbor and 0.9080 for Mesa. |
| V08.08 | PASS | Playwright observed HTTP 400 for oversized input and HTTP 429 after quota exhaustion. pgTAP verified usage reservations and budget denial. |
| Q.01 | PASS | `npm.cmd run format:check` exited 0 with `All matched files use Prettier code style!`. |
| Q.02 | PASS | `npm.cmd run lint` and `npm.cmd run typecheck` exited 0 using Nuxt 3.21.11. `npx.cmd --yes deno@2.9.9 check --no-lock --config supabase/functions/deno.json supabase/functions/process-document/index.ts supabase/functions/generate-embedding/index.ts` checked both entries and exited 0. |
| Q.03 | PASS | `git status --short --branch --untracked-files=all` and `git diff --stat` showed only the eight scoped tracked files listed above. |
| Q.04 | PASS | Full diff review and `git diff --check` passed. Pattern scans found zero credential matches in added lines and zero private provider config or credential matches in `.output/public`. |
| Q.05 | PASS | `npm.cmd run test` passed 152 tests across 13 files. `npm.cmd run build` printed `Build complete!`. On the disposable stack, 15 migrations and two seeds applied, generated types matched the committed snapshot, `supabase test db --local` passed 503 assertions, `npm.cmd run test:integration` passed four tests and `npm.cmd run test:e2e -- --workers=1` passed 29 Chromium tests in 2.3 minutes. All provider traffic in these automated checks used mocks. |
| Q.06 | PASS | Reviewed `AGENTS.md`, `CLAUDE.md`, the provider guides and the tracker. CI already enforces formatting, lint, types and tests. |
| M07.M, M08.M | BLOCKED | Independent Project Owner walkthroughs remain pending. |

### Live smoke test

The run used a disposable local Supabase stack, fictional intake and policy fixtures, one
provider per extraction job, and disabled fallback and extraction retries. The regular local
stack stayed in mock mode.

| Check | Status | Redacted evidence |
| --- | --- | --- |
| V07.08 OpenAI extraction | FAIL | The worker recorded `configuration` after 297 ms for configured model `gpt-5.4-mini-2026-03-17`. Token and cost fields stayed null. An OpenAI model lookup independently returned 401 `invalid_api_key`. |
| V07.08 Claude extraction | FAIL | Claude returned usage for `claude-haiku-4-5-20251001`. The worker recorded `invalid_output` after 6,809 ms with 1,309 input tokens and 331 output tokens, or $0.002964 estimated inference cost. The worker created no extraction for staff review. The sanitized outcome does not identify which validation check failed. |
| M08.L OpenAI ingestion and answers | BLOCKED | `text-embedding-3-small` ingestion recorded `ingestion_failed` after 251 ms with no token usage. A model lookup returned 401 `invalid_api_key`. The run stopped before an assistant generation request. |
| M08.L Claude answers | BLOCKED | The assistant uses OpenAI for embeddings even when Claude generates the answer. The invalid OpenAI key blocked policy ingestion and the Claude assistant test was not sent. |

With the replacement OpenAI key, both model lookups returned HTTP 200. Live extraction passed
with `gpt-5.4-mini-2026-03-17`. The provider attempt took 3,408 ms and used 568 input tokens and
302 output tokens, with an estimated cost of $0.001785. The complete fictional fixture passed
validation, entered staff review, and was approved with the original extraction preserved.
The failed Claude extraction from the first run remains open.

OpenAI policy ingestion and the grounded assistant also passed with the replacement key. The
published fictional policy had one 1,536-dimensional `text-embedding-3-small` vector. Ingestion
recorded 14 tokens and 816 ms. The query used eight embedding tokens, and
`gpt-5.4-mini-2026-03-17` returned the expected citation in 1,516 ms with 244 input tokens and
59 output tokens. The estimated generation cost was $0.000449. The first rejected ingestion
left an 11,000 micro-USD reservation. A subsequent ingestion attempt reached the disposable
daily reservation limit before making a provider request. The final smoke run used a larger
disposable reservation allowance while keeping the number of approved vendor requests bounded.

Claude answer routing reached `claude-haiku-4-5-20251001` after successful OpenAI query embedding
and retrieval of one context chunk. Claude returned `insufficient` on a supported paraphrase and
produced no citation. The attempt took 2,217 ms with 484 input tokens and 12 output tokens, or
$0.000544 estimated generation cost. This verifies live Claude connectivity and leaves the
supported answer criterion failed. The unrelated question correctly returned `insufficient` with
no sources after a seven-token OpenAI query embedding and zero generation attempts. The
replacement-key run recorded $0.002782 in estimated inference cost across the successful OpenAI
extraction, live embeddings and both answer attempts. This is usage-based estimation without a
vendor billing export.

### Claude extraction and grounded answer correction

An owner-approved live diagnostic with fictional inputs reproduced the two failures. Claude
returned an empty `medications` list for an explicit “None reported” and combined separate
emergency contact lines into a non-verbatim quote. It also abstained on a supported policy
paraphrase. The diagnostic recorded 1,309 input and 331 output tokens for extraction and 479
input and 13 output tokens for the answer, with $0.003508 in estimated inference cost.

`intake-admin-v2` requests one or more items for populated medication and allergy lists and
specifies contiguous citations and how to record explicit absence. The worker accepts the legacy
prompt setting and records the version it sends. `grounded-policy-v3` sends source chunks as a
JSON array and explains how an exact sentence can support a paraphrase. Application validation
continues to enforce verbatim evidence, clinic-scoped citations and authorized staff review.

| Check | Status | Evidence |
| --- | --- | --- |
| V07.08 | PASS | OpenAI passed in the replacement-key run above. The fixed Claude worker produced a valid extraction for staff review, preserved the explicit medication absence and kept the original after approval. Claude Haiku 4.5 took 6,581 ms for the provider attempt with 1,405 input and 336 output tokens, with $0.003085 estimated inference cost. |
| M08.L | PASS | OpenAI ingestion and the OpenAI answer passed above. Claude Haiku 4.5 answered the previously declined paraphrase with the expected verbatim citation in 1,697 ms, using 541 input and 60 output tokens. Claude generation was estimated at $0.000841 and the 12-token OpenAI query embedding at $0.000001. The unrelated question and abstention were verified above. |

The diagnostic and retest together recorded $0.007435 in estimated inference cost. The earlier
OpenAI live results preceded these shared request changes. The current OpenAI request shape was
checked with injected HTTP responses. The regular local stack stayed in mock mode, and the
disposable live stack was stopped with the live credentials removed from its worker file.

Files updated for this correction were `.env.example`, `docs/assistant.md`,
`docs/extraction-review.md`, `docs/implementation-status.md`,
`server/services/grounded-answer.service.ts`, and the shared Edge `ai-config.ts`, `ai-provider.ts`,
`intake-extraction.prompt.ts` and `intake-extraction.schema.ts`. The extraction and grounded
assistant unit suites now cover the revised request contracts and the existing output checks.

| Check | Status | Correction recheck evidence |
| --- | --- | --- |
| Q.01 | PASS | `npm.cmd run format:check` reported `All matched files use Prettier code style!`. |
| Q.02 | PASS | `npm.cmd run lint`, `npm.cmd run typecheck` on Nuxt 3.21.11, and Deno 2.9.9 checks of `process-document` and `generate-embedding` exited 0. |
| Q.03 | PASS | Reviewed `git status --short --branch --untracked-files=all` and `git diff --stat`. Files were scoped to the existing provider follow-up and the correction listed above. |
| Q.04 | PASS | Reviewed the full diff and ran `git diff --check`. The public build scan found zero private provider config names or credential patterns. |
| Q.05 | PASS | `npm.cmd run test` passed 154 tests and `npm.cmd run build` completed. The disposable mock stack passed 503 pgTAP assertions and four integration tests. Generated database types matched the snapshot. The browser run initially exceeded its 60-second startup timeout. With a 120-second timeout in the disposable Playwright configuration, all 29 Chromium tests passed in 4.0 minutes. Mock retrieval again returned all expected sources for 58 supported cases and abstained on eight negative cases. |
| Q.06 | PASS | Reviewed the project instructions, prompt version compatibility, related guides, and recorded live evidence. The CI checks remain configured. |

### Live verification of `main` on 2026-12-15

With owner approval, the bounded live smoke tests passed on `2d5081f` using a disposable local
Supabase stack and fictional fixtures. Each provider ran as primary with fallback disabled. The
extraction worker allowed one attempt per upload. Both results passed validation, entered staff
review, preserved the reported absence of medications, and kept the original after approval.

| Check | Status | Model | Observed result | Provider latency | Input / output tokens | Estimated cost |
| --- | --- | --- | --- | ---: | ---: | ---: |
| V07.08 | PASS | `gpt-5.4-mini-2026-03-17` | Extraction validated and approved | 2,384 ms | 640 / 301 | $0.001835 |
| V07.08 | PASS | `claude-haiku-4-5-20251001` | Extraction validated and approved | 3,962 ms | 1,405 / 336 | $0.003085 |
| M08.L | PASS | `text-embedding-3-small` | Ingested and published one fictional policy with a 1,536-dimensional vector | 758 ms | 11 / — | $0.000001 |
| M08.L | PASS | `gpt-5.4-mini-2026-03-17` | Answered the supported question with one expected verbatim citation | 1,370 ms | 310 / 62 | $0.000512 |
| M08.L | PASS | `claude-haiku-4-5-20251001` | Answered the supported paraphrase with the same citation | 1,886 ms | 544 / 64 | $0.000864 |
| M08.L | PASS | `text-embedding-3-small` | The unsupported question returned `insufficient` with no citations and zero generation attempts | — | 7 / — | $0.000001 |

The supported questions used eight and 12 query embedding tokens, respectively. The app's
usage-based estimate for the full run was $0.006300, including embeddings. The two smoke runners
exited 0. The disposable stack was stopped and its provider credentials were removed. Both regular
local configuration files still have mock mode enabled. Independent owner walkthroughs remain
pending. This tracker is the only tracked file changed for the verification.

### Interview workspace on 2026-12-15

The regular loopback workspace now runs the patient assistant, policy indexing and extraction with
OpenAI primary and Claude fallback. The ignored Nuxt and Edge files share the OpenAI embedding
model and matched worker secrets. The notification worker uses its local mock transport. The
checked-in example explicitly opts into mocks for a fresh clone and CI continues to use mocks.
The UI and seeded labels use product wording and retain the fictional-data and clinical-use notices.

The local database was missing migrations `20261213000400` through `20261213000600`. A loopback
dry run confirmed those three pending migrations. `supabase db push --local` applied them and
brought the regular workspace to 15 migrations. The workspace used fixed-ID updates for the
original fictional profiles, patients and services. Existing policy wording was revised through
the authorized knowledge API. All 31 published fictional documents, including the existing ferry
policy, now have 1,536-dimensional `text-embedding-3-small` vectors. A temporary quota of up to
650,000 micro-USD covered indexing reservations. Both ignored files returned to the prior 200,000
micro-USD setting. Reservations expire from the daily budget at midnight UTC.

| Check | Status | Evidence |
| --- | --- | --- |
| V07.01–V07.07 | PASS | Chromium verified complete and ambiguous mock extraction, concurrent job invocation, file limits, approval and role isolation. Vitest and pgTAP covered provider error and timeout handling, fallback, validation and stale leases. |
| V08.01, M08.L | PASS | The local authenticated knowledge workflow completed 32 live ingestions for 31 policies, including a wording correction. OpenAI reported 561 embedding tokens with a combined usage-based estimate of $0.000032. |
| V08.02, V08.06, V08.08 | PASS | Mock Chromium checks covered failed ingestion and retry, instruction-like source text, unauthorized retrieval, and the HTTP 400 input and HTTP 429 quota responses. |
| V08.03, V08.04 | PASS | Both clinics answered the opening-hours question via `gpt-5.4-mini-2026-03-17` and cited their own policy. Harbor's citation opened in Chromium. Answer generation and three query embeddings were estimated at $0.001478. |
| V08.05 | PASS | The live assistant abstained on the unsupported helicopter parking question without sources or a generation attempt. |
| V08.07 | PASS | `npm.cmd run assistant:evaluate -- --verbose` used mocks and returned all and only labeled sources for all 58 supported questions and abstained for all eight negative labels. Recall@8 was 0.9310 keyword and 1.0000 vector and hybrid for both clinics. Hybrid MRR@8 was 0.9080 for Harbor and 0.9483 for Mesa. |
| V07.08 | PASS | The regular workspace uploaded the synthetic `interview-intake.txt` and OpenAI returned `review_required` after the missing migrations were applied. The authorized staff API confirmed the expected medication absence. The extraction used 640 input and 303 output tokens with an estimated cost of $0.001844. Claude was verified separately in the preceding smoke run. |
| Q.01 | PASS | `npm.cmd run format:check` reported that all matched files use Prettier code style. |
| Q.02 | PASS | `npm.cmd run lint` and `npm.cmd run typecheck` exited 0 with Nuxt 3.21.11. Deno 2.9.9 checked `process-document` and `generate-embedding` successfully. |
| Q.03, Q.04 | PASS | Reviewed changes on `milestone-08/interview-readiness`, including the recaptured staff image. `git diff --check` passed. Both private configuration files are ignored. The public build had no matches for private configuration identifiers or credential patterns. |
| Q.05 | PASS | `npm.cmd run test` passed 154 tests across 13 files. `npm.cmd run build` completed. A disposable local stack passed four integration tests and 503 pgTAP assertions. Generated database types matched the tracked snapshot. Chromium passed 27 of 29 checks in the first run. The two failures asserted the previous copy. With the updated assertions, the landing check passed on Nuxt dev and the document storage check passed in 8.7 seconds against the production build after a cold dev retest timed out. |
| Q.06 | PASS | Reviewed `AGENTS.md`, `CLAUDE.md`, the first-run mock configuration, the local setup guide and the prepared walkthrough. |

The Harbor scheduling API returned 11 bookable slots for the prepared December 18 morning.
The synthetic extraction remains queued for staff review. The landing-page workspace image was
recaptured using the prepared fictional clinic. Owner walkthroughs remain pending.

Changed files include `.env.example`, `nuxt.config.ts`, `README.md`, `pages/index.vue`,
`server/api/documents/index.post.ts`, `shared/intake-fields.ts`,
`supabase/functions/generate-embedding/index.ts`, `supabase/seed.sql`, `supabase/seed-knowledge.sql`,
and `scripts/assistant-evaluation.ts`. Updated Vue components are `AssistantChat.vue`, `AuthCard.vue`,
`DocumentDetail.vue`, `DocumentPortal.vue`, `ExtractionReviewPanel.vue`, `IntakeDetail.vue`,
`KnowledgeDocumentManager.vue`, `PatientDashboard.vue`, `PatientNotifications.vue`,
`SchedulingHeader.vue` and `StaffDashboard.vue`. Updated Chromium fixture references are in
`appointment-booking.spec.ts`, `document-storage.spec.ts`, `foundation.spec.ts`,
`patient-intake.spec.ts` and `staff-operations.spec.ts`. Updated
documentation includes `api-reference.md`, `appointments.md`, `demo-guide.md`, `intake.md`,
`local-setup.md`, `staff-operations.md`, this tracker, and `assets/screenshots/staff-dashboard.jpg`.

## Repository and documentation review

- The initial Git repository had an unborn `main` branch and zero configured remotes. The workspace
  contained the specification PDFs, the coding standards and empty `AGENTS.md` and `CLAUDE.md`
  files. The package manifest, lockfile, application scaffold, Supabase project and tests were added
  in Milestone 01 on `milestone-01/foundation`.
- Reviewed all 64 pages across 15 PDFs using a local text extractor. The two standardized addendum
  pages were checked across all PDFs and match one another by section.
- This preparation added project instructions in [AGENTS.md](../AGENTS.md), a Claude Code import
  and instructions in [CLAUDE.md](../CLAUDE.md), and this tracker.
- The milestone records below contain the execution evidence. CI, comprehensive benchmarking and
  separately approved live-service checks have their own verification entries.

## Dependencies and specification questions

| Milestones | Finding and planning interpretation |
| --- | --- |
| 01 | Node.js `v24.18.0`, npm `11.16.0`, Git `2.55.0.windows.1` and Docker `29.6.2` were verified on Windows. The initial Docker preflight failed while Docker Desktop was closed. It passed after the Linux engine started. |
| 01, 07–09 | The locked Supabase module accepts the original `SUPABASE_URL`/`SUPABASE_KEY` environment names and Nuxt's `NUXT_PUBLIC_SUPABASE_URL`/`NUXT_PUBLIC_SUPABASE_KEY`. The README documents the private Nuxt runtime settings and the separate worker secret store. Live verification needs explicit authorization. |
| 02–03 | The schema comes before fully implemented tenant policies. Keep newly created tables unavailable to public and ordinary client roles until intended policies and grants are in place. Verify this in V02.06. |
| 02, 08 | M02 adds a nullable `real[]` knowledge embedding field and leaves it empty in the fixtures. M08 specifies enabling pgvector and migrating the column to `vector(1536)` for the default model. |
| 02, 04, 09 | M04 requires transactional notification rows and stale reminder invalidation before M09 ships the dispatcher. M02 provides the base job table. M04 needs the booking-side contract. M09 adds scheduled dispatch, retry and SES behavior. |
| 03–08 | M04 enumerates routes for workflows delivered by other milestones. M03 owns the initial auth behavior. Treat the remaining route inventory as cross-milestone planning and reconcile the exact paths against the relevant feature PDFs before shipping each workflow. M03 verification and reset mail can be exercised with local Auth email capture. |
| 06–07, 10 | M06 describes a side-by-side review surface and calls for an extraction placeholder. M07 supplies real extraction behavior, human correction and one review task per result. M02 supplies the task table and M10 expands task triggers and staff operations. Preserve the single-result and single-task checks when layering these features. |
| 08, 12–13 | M08 already requires a labeled retrieval comparison with Recall@K and MRR. M13 expands evaluation to 100 questions. M12 requires ordinary CI without paid provider calls. The PDFs leave the deterministic embedding fixture method and the initial retrieval dataset size open. |
| 07, 09, 12–15 | Live provider checks and deployments depend on authorization. Later PDFs also allow documented blockers, conditional services or deployment links when available. The common gate still requires all required checks to pass. Keep blocked live checks visible and report verified local checkpoints separately. Resolve any disputed applicability before closing the milestone or proceeding. |
| 09, 12–14 | AWS CLI, SAM CLI, k6 and GitHub CLI were not found on PATH during this inventory. SAM is needed by M09 even for the local build check, and k6 is needed for M13. GitHub CLI is optional when a GitHub repository is accessible through another workflow. No Git remote is configured. GitHub permissions and branch controls, AI provider credentials, an authorized load-test target, dedicated Supabase and Vercel access, and any approved SES sandbox identities remain unverified. |
| Source reference | The milestone footers cite `DentalFlow_AI_Codex_Implementation_Plan.pdf` v1.0. That standalone document is absent from this workspace. This tracker draws on the 15 supplied guides and the shared standards. |

## Evidence and completion rules

Use `PASS` for an executed check that meets its expected outcome, `FAIL` for an executed check that
misses it and `BLOCKED` when a check cannot be executed. `BLOCKED` in the baseline tables means the
milestone lacks an approved implementation and the check has no execution evidence, except where
a specific reason is shown. Append dated command output or a redacted screenshot or run reference
along with the changed files. Keep local and mock runs distinct from approved live runs and record
actual test totals, coverage and performance. All applicable milestone and code-quality checks must
pass before marking a milestone complete. Document justified exceptions and obtain approval before
proceeding.

### Shared quality checks for all 15 milestones

Each row applies to every milestone. The table gives the default for milestones awaiting
implementation. The Milestone 01 record gives its current results for these same six checks.

| ID | Required verification | Baseline |
| --- | --- | --- |
| Q.01 | Run `npm run format:check`. If needed, format the intended changes and recheck the diff. | BLOCKED |
| Q.02 | Run `npm run lint` and `npm run typecheck`. Require exit 0 and review warnings, disables and unsafe types. | BLOCKED |
| Q.03 | Run `git status --short` and `git diff --stat`. Manually inspect names, locations and route conventions, including new files. | BLOCKED |
| Q.04 | Review the full diff and untracked changes for readability, scope, dead or duplicate code and debug output. Record justified exceptions. | BLOCKED |
| Q.05 | Run `npm run test`, `npm run build` and milestone-specific checks. Review regressions and skipped tests. | BLOCKED |
| Q.06 | Verify docs, command evidence and individual check states. From M12, enforce `format:check` alongside lint, typecheck and tests in CI. | BLOCKED |

## Milestone records

### 01 · Foundation and local setup

[Milestone 01 specification](milestones/01_foundation_and_local_setup.pdf)

**State** · Complete. All 13 required checks passed.

**Dependencies** · Existing Git repository, local toolchain and user approval.

**Completion criteria** · Scaffold Nuxt 3 with compatible locked dependencies, strict TypeScript, environment validation, local mocks, formatting, lint, unit and E2E scripts. Start local Supabase and document a clean setup with a real smoke test and a tracked lockfile.

#### Implementation checklist

1. [x] Read the project sources, inspect Git and the workspace, verify Node/npm/Git/Docker and
   VS Code, and establish an initial commit and milestone feature branch.
2. [x] Scaffold the official Nuxt 3 starter in the existing repository and preserve project docs.
3. [x] Install and lock the compatible Nuxt/Vue, Supabase, Zod, provider SDK, date, Nuxt UI and
   Tailwind packages, plus TypeScript, ESLint, Prettier, Vitest, Playwright, Supabase CLI and Faker.
4. [x] Establish strict TypeScript, lint and format rules, environment and artifact ignore rules,
   npm scripts, private runtime config, validated environment values and default mock behavior.
5. [x] Initialize the local Supabase project, start it with Docker and check DB, Auth and Studio.
6. [x] Add meaningful unit and browser smoke tests and document setup from a fresh clone.
7. [x] Run V01.01–V01.07 and Q.01–Q.06, fix failures, repeat the completion gate and record
   commands, observed outcomes, supporting evidence and any remaining blockers.

#### Verification on 2026-12-10

Windows commands used `npm.cmd` and `npx.cmd`. `--no-install` kept npx on the locked CLI.

| ID | Command or procedure | Expected result | Actual result and supporting evidence | Status |
| --- | --- | --- | --- | --- |
| V01.01 | `node -v`, `npm -v`, `git --version`, `docker version`, and `code --version`. | Tools report versions and the Docker server responds. | Node `v24.18.0`, npm `11.16.0`, Git `2.55.0.windows.1`, VS Code `1.150.0`, Docker client and Linux server `29.6.2`. Docker Desktop was initially closed. After starting it, `docker version` showed `Server: Docker Desktop 4.83.0`. | PASS |
| V01.02 | `npm ls nuxt`. | The installed Nuxt major version is 3. | Exit 0. `nuxt@3.21.11` at the root and deduplicated for the Nuxt builder and Nitro server. | PASS |
| V01.03 | `npx supabase init`, `npx supabase start`, `npx supabase status`, `pg_isready` in the Postgres container, and HTTP checks for Auth health and Studio. | Local Postgres, Auth, and Studio are available without modifying hosted services. | `start` and `status` exited 0. Postgres reported `accepting connections`. The Auth health endpoint at `127.0.0.1:54321` and Studio at `127.0.0.1:54323` returned HTTP 200. Status had no linked hosted project. | PASS |
| V01.04 | `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build`. | Exit 0 for each command, with a nonempty smoke suite and a successful production build. | All five commands exited 0. The install added 1,001 packages and ran `nuxt prepare`. Vitest reported one file and 10 passing tests. Nitro reported `Build complete!` and produced `.output/server/index.mjs`. The build issued a size warning for a 605.29 kB minified client chunk. | PASS |
| V01.05 | `npm run test:e2e` started `npm run dev` and opened `http://localhost:3000` in Chromium. Repeated without the shell's conflicting `NO_COLOR` setting. | The page renders without browser console or server errors. | Exit 0 with `1 passed (20.1s)` on the clean repeat. The test asserted HTTP 200, the heading, the fictional-data notice, no browser console errors or server 5xx responses, and the absence of private config names in the HTML. The clean run's dev output contained no server errors. | PASS |
| V01.06 | `git check-ignore .env`, `git ls-files -- .env.example package-lock.json`, Git diff review and a redacted scan of tracked files and public build assets. | `.env` is ignored. Only the template is tracked alongside a committed lockfile, with no credentials or generated build/test output in Git. | Git returned `.env`, `.env.example`, and `package-lock.json` from the relevant commands. `git diff --check` was clean. Exact current local credential values matched zero tracked files. A separate scan of eight public build assets found zero private local values. No generated or local environment artifacts were tracked. | PASS |
| V01.07 | Use `git clone --no-local --branch milestone-01/foundation` into a clean temporary folder. Follow the README with `npm ci`, `npx supabase start`, `npx supabase status`, a fresh `.env` copied from the template, format, lint, typecheck, unit and build commands, `npx playwright install chromium` and `npm run test:e2e`. | The app starts with local Supabase and mocks, without paid credentials, from a clean checkout. | Clone `6884908` initially had no `.env` or `node_modules`. Install, Supabase checks and all npm commands exited 0. Postgres accepted connections and Auth and Studio returned HTTP 200. Only local Supabase settings were filled in. Vitest reported 10 passed and Chromium reported `1 passed (17.0s)`. Git stayed clean. | PASS |

| ID | Command or procedure | Expected result | Actual result and supporting evidence | Status |
| --- | --- | --- | --- | --- |
| Q.01 | `npm run format:check`. | Exit 0 with no formatting violations in supported files. | Exit 0. Prettier reported `All matched files use Prettier code style!` after formatting the README and Supabase JSONC. The supplied coding specification and this evidence tracker are excluded to preserve their source formatting and tables. | PASS |
| Q.02 | `npm run lint` and `npm run typecheck`. | Exit 0 with no lint errors or warnings, no type errors, and justified types. | Both exited 0. ESLint used `--max-warnings=0`. Nuxt reported no type errors. The implementation uses strict TypeScript without lint disables or unsafe casts. | PASS |
| Q.03 | `git status --short`, `git diff --stat`, `git diff --cached --stat`, and a manual check of names and placement. | All changes follow project naming and framework conventions. | Reviewed the 25 added files from the staged stat. Verified `pages/index.vue`, the runtime config schema and Nitro plugin, unit and E2E paths, and separate local Supabase configuration. | PASS |
| Q.04 | Review the full source diff, generated CLI config, lockfile changes, and checked-in file inventory. Run `git diff --check`. | Maintainable, scoped code with no dead or duplicated feature logic, temporary debug output, or unrelated changes. | Diff check exited 0. Reviewed the public configuration guard, server-only runtime settings, tests, and bootstrap files. The tar override under `@mapbox/node-pre-gyp` selects `8.1.7` and its `create` and `extract` exports were checked. | PASS |
| Q.05 | `npm run test`, `npm run build`, and milestone-specific checks. Repeat lint, typecheck, unit and build in the clean clone. | Required regression and milestone verification succeeds without hidden skips. | Unit tests and build ran successfully in both checkouts. Each checkout reported 10 unit tests and one Chromium smoke test passing, with no skipped tests. All V01 checks passed. | PASS |
| Q.06 | Compare `AGENTS.md`, `CLAUDE.md`, README, the implementation tracker, and the Milestone 01 PDF check IDs. | Instructions, setup and recorded evidence agree. | Shared instructions and the Claude Code import agree. The README paths and environment names match the configuration and clean-clone procedure. This tracker records the executed procedure, expected and actual result, evidence and status for all seven V01 and six quality checks. | PASS |

#### Changes and decisions

- Initial project specification commit `3fad816` and foundation commit `6884908` on
  `milestone-01/foundation`. The foundation added the Nuxt shell and index page, Tailwind styles,
  private runtime configuration validation, Supabase CLI config, formatting and ignore rules,
  the npm manifest and lockfile, and Vitest and Playwright tests. See [README](../README.md) for setup.
- Locked Nuxt `3.21.11`, Vue `3.5.47`, Vue Router `4.6.5`, Nuxt UI `3.3.7`, Tailwind `4.3.5`,
  Supabase CLI `3.6.0`, Supabase Nuxt module `2.1.0`, TypeScript `5.9.3`, ESLint `10.16.0`,
  Prettier `3.10.2`, Vitest `5.1.2`, Playwright `1.66.0`, and the requested Supabase client,
  Zod, provider SDKs, Lambda SDK, date utilities and Faker. See [package.json](../package.json).
- The app binds to loopback for development. Mock mode defaults to on. The foundation calls no AI,
  Lambda or email services. Supabase initializes the local stack with seeding and optional log
  aggregation disabled. App tables and seed records belong to Milestone 02.
- `npm audit` reported 15 moderate advisories and zero high or critical findings for the final
  dependency tree. Vue and the scoped tar dependency were updated to address high findings.
  Remaining recommendations include upgrades that require Nuxt 4. The locked app preserves the
  required Nuxt 3 stack.
- One non-interactive Supabase status capture printed the built-in local development credentials
  in command output. The disposable stack was stopped and replaced. The CLI reused its built-in
  local defaults. Subsequent verification prints only selected redacted status fields. The
  credential and build scans in V01.06 found no private values in tracked files or public assets.
- The local stack was stopped after the clean-clone verification. To reopen the demo, start
  Docker Desktop if needed, then run `npx.cmd supabase start` and `npm.cmd run dev` from this
  workspace and open `http://localhost:3000`. The ignored `.env` is already configured locally.

### 02 · Database migrations and data model

[Milestone 02 specification](milestones/02_database_migrations_and_data_model.pdf)

**State** · Complete and locally verified on `milestone-02/database-model`.

**Dependencies** · Milestone 01 and local Supabase. Verified PostgreSQL 17.12 on Docker 29.6.2.
The project is unlinked, and local reset preflight confirmed loopback host `127.0.0.1` and port
`54322`. The first reset began with zero public tables. The existing lockfile and dependency
versions were retained.

#### Implementation checklist

1. [x] Read the project instructions, Milestone 02 PDF and shared contracts in the dependent
   milestone PDFs. Inspect Git, Docker, Nuxt and the Supabase configuration.
2. [x] Reconfirm the foundation with an install, quality checks and the Chromium smoke test,
   including a clean clone of the Milestone 01 branch.
3. [x] Add clinical and workflow tables in dependency order, with tenant-consistent foreign keys,
   status enums, appointment overlap protection, required indexes and closed client access.
4. [x] Seed both fictional clinics and separate patient, staff and administrator accounts.
5. [x] Generate the database types with the locked CLI and connect them to the Nuxt Supabase module.
6. [x] Add rollback tests, ER diagrams and manual verification instructions.
7. [x] Commit the verified changes after user approval.

#### Schema and fixtures

- `20261212000100_create_clinical_schema.sql` creates `clinics`, `profiles`,
  `clinic_memberships`, `patients`, `providers`, `services`, `availability` and
  `appointments`. Memberships link Auth-backed profiles to clinics. Composite foreign keys
  enforce tenant consistency. The partial GiST exclusion constraint applies to active
  appointments and uses half-open timestamp ranges.
- `20261212000200_create_workflow_schema.sql` creates `intake_forms`, `documents`,
  `document_jobs`, `ai_extractions`, `tasks`, `knowledge_documents`, `knowledge_chunks`,
  `notifications`, `notification_jobs` and `audit_logs`. Intake versions link to their
  appointment and its patient. Document jobs, extractions, knowledge chunks and outbox rows
  reference parents in their own clinics. Tasks, notifications and audit actors reference
  memberships where applicable. The full schema has 23 foreign keys.
- All application tables use deny-by-default RLS and explicitly revoke client grants. Milestone 03
  will add role-specific policies and grants. The M04 appointment exclusion constraint is already
  in place as requested here. M04 still owns booking transactions, duration enforcement and API
  status transitions. Milestone 08 will migrate nullable `real[]` embeddings to pgvector. The
  fixtures do not populate embeddings.
- Each fictional clinic has three profiles, three memberships, two patients (one unclaimed),
  one provider, two services, one availability window, two appointments and one task. Across both
  clinics there are six Auth users and six email identities. Fixed IDs and domain values matched
  across two resets. Insert timestamps and salted password hashes are generated on load. Intake,
  file, knowledge, notification and audit tables seed empty.

#### Verification on 2026-12-12

Windows commands use `npm.cmd` and `npx.cmd`. All service checks used local Docker.
The locked CLI prints a deprecation warning for the explicit `--local` flag.

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V02.01 | `npx.cmd --no-install supabase db reset --local` twice after checking the local URI and Docker container | Both ordered migrations and the seed apply from empty | Both resets exited 0 and reloaded the seed | PASS | CLI logged both migration names and `Target: local stack (127.0.0.1:54322)` |
| V02.02 | `npx.cmd --no-install supabase gen types typescript --local`, exact comparison, and `npm.cmd run typecheck` | Fresh types match the committed snapshot and typecheck exits 0 | Exact match with the snapshot and exit 0 for typecheck. The user approved committing the snapshot | PASS | Snapshot SHA-256 `43d24fc5546447648adadc3ba75e1ea6af708e8175f3d41d14218774d48a5a42` |
| V02.03 | Inspect local Studio's Table Editor and Schema Visualizer in Chromium and compare edges with `pg_constraint` | All specified tables and relationships appear, including both job tables | All 18 public tables, both fictional clinic rows and all 23 foreign key edges appeared | PASS | Studio rendered the document-job and notification-job edges and all three appointment references |
| V02.04 | Run rollback pgTAP inserts, including duplicate membership, invalid duration and time ranges, and cross-clinic references | Each invalid insert fails with the expected database error | All targeted assertions passed | PASS | Tests verified `23505` (unique), `23514` (check) and `23503` (foreign key) |
| V02.05 | Query `pg_indexes`, count fixtures and fingerprint their domain values before and after reset | Membership, appointment, task and due-job indexes exist and clinic fixtures repeat | Required indexes were present. Fixture counts and fingerprints matched | PASS | Two clinics, six accounts, six memberships, four patients, two providers, four services, two windows, four appointments and two tasks |
| V02.06 | `npx.cmd --no-install supabase test db --local` and local REST read checks | Database tests pass and both client roles are denied on every table | One file and 114 assertions passed. All 18 tables rejected reads from each role | PASS | `Result: PASS`; REST returned `42501` with HTTP 401 for anonymous and 403 for authenticated requests |
| M02.A | Start Supabase and check CLI status, `pg_isready`, Auth and Studio. Sign in with the six fixture identities against local Auth | Local stack is healthy and each fixture identity signs in | Postgres accepted connections, Auth health and Studio returned 200, and six sign-ins returned the expected user IDs | PASS | Docker container `supabase_db_dentalflow-ai`; API and Studio on loopback |
| M02.B | Open two PostgreSQL sessions and insert overlapping active appointments for the same provider | At most one write persists | The second insert waited for the first, then failed after the first committed. Exactly one row persisted | PASS | Rejected with `23P01`; the temporary appointment was removed |
| M02.C | Repeat Milestone 01 preflight and clean-clone setup. Run `npm.cmd run test:e2e` again with the Milestone 02 files | Foundation page and fictional-data notice still render without browser or server errors | Foundation install, checks and Chromium passed in both baseline checkouts. M02 passed in the temporary checkout and again in the workspace after a clean dependency reinstall | PASS | Baseline ran 10 unit tests and one Chromium test per checkout. Final workspace Chromium run reported `1 passed (9.4s)` without dev-server errors |
| Q.01 | `npm.cmd run format:check` | Supported files pass formatting | Exit 0 | PASS | `All matched files use Prettier code style!` |
| Q.02 | `npm.cmd run lint` and `npm.cmd run typecheck` | Both exit 0 with strict TypeScript and zero lint warnings | Both exited 0 | PASS | ESLint ran with `--max-warnings=0`; Nuxt consumed the generated schema types |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat`, and per-file `git diff --no-index --stat` | Only scoped files, with standard names and locations | Reviewed tracked edits and all new paths on the milestone feature branch | PASS | Changed-file inventory below |
| Q.04 | Review tracked and new sources, migration order, generated output, secrets and whitespace | Readable, maintainable changes with no private values in the source or public bundle | Handwritten checks passed. The raw CLI-generated file retains generator whitespace and is excluded from formatting and lint | PASS | `git diff --check` and new-file whitespace checks; zero known private matches across 35 source files and eight public assets; only `.env.example` tracked |
| Q.05 | `npm.cmd run test`, `npm.cmd run build` and milestone-specific local checks | Tests and build succeed | 10 Vitest tests passed; build and required local database procedures exited 0 | PASS | Nitro reported `Build complete!`; baseline 605.29 kB minified chunk warning persisted |
| Q.06 | Compare `AGENTS.md`, `CLAUDE.md`, both READMEs, the database guide, the milestone PDF and this evidence | Instructions, schema and evidence agree | Manual verification instructions and all required checks are recorded | PASS | [Database model and verification guide](database-model.md) |

#### Changed files

- `supabase/migrations/20261212000100_create_clinical_schema.sql`
- `supabase/migrations/20261212000200_create_workflow_schema.sql`
- `supabase/seed.sql`, `supabase/config.jsonc` and `supabase/tests/database/data_model.test.sql`
- `types/database.types.ts` and `nuxt.config.ts`
- `README.md`, `supabase/README.md`, `docs/database-model.md` and
  `docs/implementation-status.md`

Local verification required no hosted deployment, paid provider, or email dispatch. The user
requested Milestone 03 and subsequently approved the Milestone 02 commit.

An earlier workspace smoke run passed its browser assertions but logged Vite `#app-manifest`
pre-transform errors during startup. The isolated checkout had clean output with the same app
changes. Moving the old local dependency directory aside and reinstalling from the unchanged
lockfile produced a clean repeat in the workspace. The build's existing chunk-size warning and the
lockfile's 15 moderate npm advisories were unchanged.

### 03 · Authentication and tenant authorization

[Milestone 03 specification](milestones/03_authentication_and_tenant_authorization.pdf)

**State** · Complete and locally verified on `milestone-03/authentication`.

**Dependencies** · Milestones 01 and 02. After the user approved the predecessor commit, Milestone 02
was recorded as `966a90b` and the Milestone 03 branch was created from it. Before implementation,
the foundation smoke test and 10 Vitest tests passed, the 114 existing database assertions passed,
and local generation matched the Milestone 02 type snapshot.

#### Implementation checklist

1. [x] Review the authoritative PDFs, Git state, schema, RLS, Supabase configuration, and previous
   verification evidence. Identify the predecessor commit gate and resolve it with approval.
2. [x] Enable local confirmation and recovery mail. Add patient registration, login, logout,
   verification, recovery, and cookie-backed session handling.
3. [x] Use verified Supabase identities and authoritative clinic membership at each boundary. Guard
   role routes and independently enforce scoping in protected Nitro handlers and RLS.
4. [x] Add expiring, verified-address invitations for clinic administrators and transactional audit
   metadata for invitation issuance and role grants.
5. [x] Seed an unassigned fixture, regenerate types, and add rollback pgTAP and Chromium tests.
6. [x] Document the permission matrix, local account setup, user flows, and manual verification.
7. [x] Commit the Milestone 03 changes and generated types for the requested GitHub push.

#### Architecture and scope

- Migration `20261212000300_add_clinic_authorization.sql` adds patient bootstrap, a limited public
  clinic directory, nonrecursive role checks under a private schema, authenticated read policies,
  and a private patient-object read policy. The clinic and user composite keys from Milestone 02
  were preserved. Direct client writes remain closed. Worker tables retain no client grant.
- Migration `20261212000400_add_clinic_invitations.sql` adds a clinic-scoped invitation table and
  two restricted operations. An administrator can share a three-day link for staff or admin access.
  Only the verified recipient can accept it. Issuance and acceptance are audited without storing
  the email address or invitation link in audit events. The app does not need a service-role key.
- The local Supabase configuration enables confirmation and recovery templates and uses the
  Docker-hosted inbox. Verification and recovery links require a user action before consumption.
  Same-origin JSON writes use bounded validation. Auth cookies are HTTP-only, same-site and
  secure in production. Nitro does not put raw sessions into rendered pages. Access tokens follow
  the Supabase expiration configured in the local stack.
- The 114 Milestone 02 assertions remain in place. The grant assertions now expect scoped
  authenticated reads where Milestone 03 authorizes them, while continuing to reject direct
  writes and client reads of both job tables. The pre-change results are recorded above.
- Booking, intake and document workflows still own their business mutations and audit events in
  their respective milestones. Milestone 03 authorizes the existing schema and supplies the
  access patterns those workflows will use.

#### Verification on 2026-12-12

All services and email delivery used Docker on the local machine. PowerShell commands use the
`.cmd` launchers. The locked CLI reports a deprecation warning for the explicit local flag.

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V03.01 | Chromium registration with additional `role=admin`, plus Auth bootstrap pgTAP | Verified account gets patient access only | Registration and confirmation succeeded and the authoritative membership was patient | PASS | Chromium opened Patient portal; pgTAP verified untrusted role metadata |
| V03.02 | Chromium login and logout for both patient, staff and administrator fixtures and the unassigned account | Correct portal and clinic, with unauthorized routes denied | Each role entered its own portal, cross-clinic routes were denied, and unassigned account saw the access-unavailable page | PASS | Six role tests and the unassigned account scenario |
| V03.03 | Anonymous, malformed-session, wrong-origin, and forged-resource Nitro requests | Reject with 401, 403, or 404 without disclosure | Valid same-clinic access returned 200. Missing and malformed sessions returned 401, unauthorized clinics 403, and hidden patients 404 | PASS | Chromium request assertions against local Nitro |
| V03.04 | `npx.cmd --no-install supabase test db --local` using real database roles and different authenticated claims | Ownership, cross-clinic reads and writes, job and Storage access behave as intended | 166 assertions passed in two files, including 114 model assertions and 52 authorization assertions | PASS | `Files=2, Tests=166`, `Result: PASS` |
| V03.05 | Issue an invitation as patient, another clinic administrator, and the correct administrator. Accept under the correct and wrong email, then attempt replay | Only authorized issue and verified acceptance succeeds | Unauthorized issuance, wrong-recipient acceptance and replay were denied. Same-clinic issuance and acceptance granted staff | PASS | pgTAP and Chromium. Browser scenario also verified separate patient and staff memberships in two clinics |
| V03.06 | Inspect issuance/grant audit rows, session cookies, browser responses, and build assets | Metadata-only audit and no privileged values exposed | End-to-end tests confirmed two metadata events. Production preview verified secure HTTP-only cookies, same-origin requests, and no raw access token in protected HTML. The scan found zero known private values | PASS | Chromium, SQL, and redacted scans of 71 source files and 28 public build files |
| M03.A | Loopback preflight, `supabase db reset --local`, and fresh type generation | All migrations and fixtures apply from empty and types match | Four migrations applied, fixture seed reloaded, regenerated types matched exactly | PASS | CLI reported `Target: local stack (127.0.0.1:54322)`; snapshot SHA-256 `8985588e14851463b3ebd9d8bf7f08f4dc08b13d0475a9e6a71acab4e32bddf3` |
| M03.B | Chromium with the local email inbox, confirmation and recovery links, reload, login and logout | Unverified and old passwords are rejected, session survives reload, and logout removes the session | Complete flow passed, including confirmation, recovery, old-password rejection, new-password sign-in, and no remaining session after logout | PASS | Local inbox on port 54324; authenticated browser and Auth session assertions |
| M03.C | Local Studio and production preview browser inspection | RLS and scoped policies are visible, the sign-in form works on mobile and via keyboard | Studio showed the invitation and appointment policies. At 375 px, the form fit and the password visibility control worked via keyboard | PASS | Studio in Chromium and policy catalog, showing 19 RLS-enabled public tables, 17 public policies, and one patient-object policy |
| Q.01 | `npm.cmd run format:check` | Supported files use expected format | Exit 0 | PASS | Prettier reported all files matched |
| Q.02 | `npm.cmd run lint` and `npm.cmd run typecheck` | Zero warnings and strict type checks pass | Both passed in final verification sequence | PASS | ESLint used `--max-warnings=0`; shared Zod and generated database types are checked |
| Q.03 | `git status --short --untracked-files=all`, tracked and new-file diff statistics | Standard names and milestone-only changes | Inspected all implementation paths and the unrelated Studio snippet | PASS | File inventory below. The user-owned snippet remained separate |
| Q.04 | Review migrations, policies, routes, tests, types, and source diff | No regression in clinic boundaries or private credential exposure | Reviewed privilege boundaries, raw generated output and fixture-only artifacts. Source and public bundle scans passed | PASS | No new dependencies. Formatting exemptions apply to generated types and evidence tables |
| Q.05 | `npm.cmd run test`, `npm.cmd run test:e2e`, `npm.cmd run build` and database tests | App, browser and database regression checks pass | 10 unit tests, 10 Chromium tests and 166 database assertions passed. Production build succeeded | PASS | Chromium reported `10 passed (29.2s)`. DB and inbox reported zero remaining E2E accounts and messages |
| Q.06 | Review the four project instruction/specification files, README, tracker and manual guide | Documentation reflects the implementation and results | Auth flows, seed accounts, permission matrix, implementation boundaries and evidence documented | PASS | [Authentication and clinic access](authentication.md) |

#### Changed files

- `nuxt.config.ts`, `playwright.config.ts`, `README.md`, and `pages/index.vue`.
- `components/AuthCard.vue`, `components/PasswordField.vue`, `components/ClinicDashboard.vue`,
  `components/ClinicInvitationForm.vue`, `composables/useAuthForm.ts`,
  `composables/useClinicViewer.ts`, `composables/useClinicSignOut.ts`, and
  `middleware/clinic-access.ts`.
- `pages/login.vue`, `pages/register.vue`, `pages/confirm-email.vue`,
  `pages/forgot-password.vue`, `pages/reset-password.vue`, `pages/accept-invitation.vue`,
  `pages/no-access.vue`, `pages/portal.vue`, and the three `*/dashboard.vue` role pages.
- `shared/auth.schema.ts`, `server/utils/auth.ts`, `server/utils/auth-request.ts`,
  `server/middleware/auth-headers.ts`, the three auth handlers in `server/api/auth/`, and the
  protected patient and invitation handlers in `server/api/clinics/` and
  `server/api/invitations/`.
- The two Milestone 03 migrations, `supabase/config.jsonc`, `supabase/seed.sql`, the two email
  templates, `types/database.types.ts`, both database tests, and
  `tests/e2e/authentication.spec.ts`.
- `docs/authentication.md` and `docs/implementation-status.md`.

Initial browser runs exposed form interaction before hydration and test timing around client
navigation. The forms now enable after mounting, and tests wait for the destination page before
interacting with it. The final build exited 0 with existing chunk-size guidance and warnings about
dependency annotations in Zod. No hosted or billable services were part of this verification.

#### Local regression recheck on 2026-12-12

Rechecked the cumulative Milestones 01–03 implementation at `cfa80e8` using synthetic fixtures
and the existing local Supabase stack. This run used the installed migrations. The original
empty-database reset evidence remains in the milestone records above.

| Checks | Command or procedure | Status | Evidence |
| --- | --- | --- | --- |
| V01.01–V01.03 | Tool versions, `npm.cmd ls nuxt --depth=0`, Supabase status and health checks | PASS | Node 24.18.0, npm 11.16.0, Git 2.55.0, Docker 29.6.2 and Nuxt 3.21.11. Local Postgres accepted connections and Auth and Studio returned HTTP 200. |
| V01.07 (fresh checkout) | Fresh local clone, `npm.cmd ci --no-audit`, loopback Supabase settings and Chromium | PASS | Install added 1,001 packages. The browser suite reported `10 passed (32.4s)` with clean startup output and an empty Git status. |
| V02.02, V02.04, V02.06, V03.04, Q.05 | `npx.cmd --no-install supabase test db --local`, local type generation and catalog checks | PASS | `Files=2, Tests=166`, `Result: PASS`. Generated types matched the committed snapshot. Catalog showed two fictional clinics, 19 RLS-enabled public tables, 17 public policies and one patient-object policy. |
| V01.05, V03.01–V03.03, V03.05–V03.06, M03.B, Q.05 | `npm.cmd run test:e2e` against local Supabase and the local email inbox | PASS | Initial run reported `10 passed (41.3s)` but Nuxt logged `#app-manifest` pre-transform errors on startup. After moving the generated workspace Vite cache aside, all 10 passed again in 32.5s with clean startup output. Zero synthetic browser-test accounts or emails remained. |
| V01.06, V03.06, M03.C | Git ignore check, a redacted text and asset scan, and production preview in Chromium | PASS | `.env` was ignored and both `.env.example` and the lockfile were tracked. Zero exact private-value matches across 71 tracked text files and 28 public assets. Preview verified the 375 px form and keyboard password control, Secure HTTP-only SameSite=Lax cookies, and protected HTML without credential fields. |
| Q.01, Q.02 | `npm.cmd run format:check`, `npm.cmd run lint` and `npm.cmd run typecheck` | PASS | All exited 0. Prettier reported all matched files use its code style. |
| V01.04, Q.05 | `npm.cmd run test` and `npm.cmd run build` | PASS | Vitest reported `10 passed (10)`. Nitro reported `Build complete!` with the existing chunk-size and Zod annotation warnings. |
| Q.03, Q.04, Q.06 | Check Git status, diff statistics, whitespace, milestone scopes and verification evidence | PASS | The only tracked change for this recheck is this tracker entry. The existing untracked Studio snippet was excluded from the test procedures. |

#### Build and startup follow-up on 2026-12-12

`nuxt.config.ts` rebuilds Vite's dependency pre-bundle at development startup, omits the unused
Supabase browser plugin, and filters the two specific Zod 4.6.7 annotation diagnostics. Rollup
already discards those invalid annotations. Nitro retains authenticated Supabase access. Updated
`docs/authentication.md` and this tracker with the change and evidence. The temporary verification
checkout was verified clean and moved to the Windows Recycle Bin.

| Checks | Status | Evidence |
| --- | --- | --- |
| V01.04, Q.05 | PASS | Production build exited 0. The largest browser chunk fell from 611.91 kB to 366.33 kB minified (192.49 kB to 126.27 kB gzip). The size and Zod annotation diagnostics were absent. |
| V01.05, V03.01–V03.03, V03.05–V03.06, M03.B | PASS | Full Chromium suite reported `10 passed (29.7s)`. Two consecutive smoke runs against the existing workspace cache each logged `Forced re-optimization of dependencies` and passed in 9.8s and 9.7s with zero manifest or pre-transform errors. |
| V03.04, Q.05 | PASS | Vitest reported `10 passed (10)`. Local Supabase reported `Files=2, Tests=166` and `Result: PASS`. Generated types matched the committed snapshot. |
| V03.06, M03.C | PASS | Production preview verified patient sign-in and the protected portal, Secure HTTP-only SameSite=Lax cookies, 375 px layout and keyboard use. Chromium observed zero page errors or direct Supabase requests. A scan found zero exact private-value matches in 28 public build assets. |
| Q.01–Q.04, Q.06 | PASS | Prettier, ESLint, Nuxt typecheck and `git diff --check` exited 0. Reviewed the Nuxt configuration and both documentation diffs. The existing untracked Studio snippet is outside the change. |

### 04 · Appointment scheduling and Realtime

[Milestone 04 specification](milestones/04_appointment_scheduling_and_realtime.pdf)

**State** · Complete. Local verification passed on `milestone-04/appointment-scheduling`. The
project owner confirmed the independent walkthrough on 2026-12-13.

**Dependencies** · 03, plus the appointment and notification job schema from 02

**Completion criteria** · Implement service and provider availability, clinic-aware booking, rescheduling, cancellation and staff status changes. Enforce half-open overlap protection in Postgres, create outbox rows transactionally, and deliver authorized Realtime updates.

#### Implementation checklist

1. Reconfirm the existing authentication, database policies, and test baseline on clean fixtures.
   Preserve the working-tree startup follow-up and existing manual demo data.
2. Reuse the service, provider and availability tables. Add protected catalog maintenance and
   serialize provider window edits with bookings so edits preserve active visits.
3. Generate clinic-day slots with Postgres timezone rules. Expose only available start/end times
   and enforce the same rules on database writes.
4. Add bounded, authorized REST endpoints backed by transactional RPCs. Retain the overlap
   constraint and write outbox and audit records in the same transaction as each change.
5. Add patient booking and appointment management, and a scoped staff schedule and catalog.
6. Connect authorized Supabase Realtime to appointment list refresh and clean up subscriptions.
7. Regenerate types, test migrations, races, lifecycle, tenant isolation and browser behavior,
   then audit the changes and record V04.01–V04.07 and Q.01–Q.06 with manual instructions.

#### Architecture and scope

- The two ordered migrations keep the original schema and exclusion constraint. Scheduling RPCs
  use the verified caller's clinic role, check patient ownership or a permitted staff-selected
  patient, and serialize booking and availability edits on the provider row. Postgres derives
  duration and generates clinic-day slots without exposing other appointments. The mutation
  transaction also writes outbox jobs and audit metadata.
- The patient pages provide booking and upcoming and previous appointments. The staff and
  administrator schedules share the daily and weekly layouts, filters, patient search, booking,
  status actions, and service and availability editors.
- The private Realtime trigger publishes only a change signal. RLS authorizes clinic staff and
  the appointment's patient account. Nitro relays signals over an authenticated same-origin
  event stream with a 20-second lifetime. Browser scopes dispose the stream and its timers.
  The Supabase bearer stays on the server.
- The REST contract, transition rules, synthetic accounts, exact routes, Studio inspection SQL,
  and scope-limited manual cleanup are in [Appointment scheduling and Realtime](appointments.md).
  Hosted rate limits would need a shared ingress quota. The local Nitro limit is per process.

#### Changed files

- `components/AppointmentBoard.vue`, `AppointmentBookingForm.vue`, `AppointmentCard.vue`,
  `ClinicDashboard.vue`, `ProviderAvailabilityForm.vue`, `SchedulingHeader.vue`,
  `SchedulingSettings.vue`, and `ServiceCatalogForm.vue`.
- `composables/useAppointmentRealtime.ts` and `useSchedulingClinic.ts`.
- `pages/patient/book.vue`, `pages/patient/appointments.vue`, `pages/staff/appointments.vue`,
  and `pages/admin/appointments.vue`.
- `server/api/appointments/` for list, booking, details, changes, cancellation, status, slots,
  timezone, patient search, and the Realtime stream. Catalog routes are
  `server/api/services.get.ts`, `services.post.ts`, `providers.get.ts`, and
  `providers/availability.get.ts` and `availability.post.ts`.
- `server/services/appointment.service.ts`, `availability.service.ts`,
  `server/utils/scheduling-error.ts`, `scheduling-request.ts`, and
  `shared/appointment.schema.ts`, `appointment.ts`, and `clinic-time.ts`.
- `supabase/migrations/20261212000500_add_appointment_scheduling.sql` and
  `20261212000600_add_private_appointment_broadcast.sql`, and regenerated
  `types/database.types.ts`.
- `supabase/tests/database/appointment_scheduling.test.sql`, `tests/unit/clinic-time.test.ts`,
  `tests/e2e/appointment-booking.spec.ts`, and `tests/support/local-demo.ts`. The existing
  authentication suite now shares local test configuration without changing its assertions.
- `nuxt.config.ts`, `eslint.config.mjs`, and `playwright.config.ts`. Dependency versions and
  the lockfile were retained.
- `README.md`, `docs/appointments.md`, and this tracker. The existing Milestone 03 startup
  follow-up and user-owned Studio snippet are separate from this milestone.

#### Verification on 2026-12-12

The baseline unit suite passed. The default local database had manually created authentication
records, so its exact fixture-count assertions failed. The same two database test files passed
all 166 assertions on an isolated clean seed before implementation. Final checks use that
disposable project on database port 55322, local Auth and email capture, and app port 3304. The
default demo and the user account data were preserved. No hosted or billable service was used.

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V04.01 | Chromium at 375 px. Book the Harbor demo exam and inspect its outbox using local SQL. | The displayed clinic time is correct. A server-derived 30-minute appointment and confirmation job persist together. | Booked 9:00–9:30 a.m. EDT. SQL returned `1800:booking_confirmation`. | PASS | `appointment-booking.spec.ts`, mobile workflow. |
| V04.02 | Send two real authenticated POST requests concurrently for the same provider, with 30-minute windows starting 15 minutes apart. | Exactly one 201 and one 409, one active appointment, and no jobs from the rejected request. | Responses were `[201, 409]`. SQL returned `1:2` for persisted active appointments and jobs. | PASS | `appointment-booking.spec.ts`, concurrency workflow. |
| V04.03 | Chromium API requests and rollback pgTAP for expired and out-of-window times, supplied duration, inactive service, unavailable provider, and foreign clinic IDs. | Reject invalid writes and leave no partial booking or orphan job. | API returned 400 for invalid input and 403 across clinics. SQL assertions verified no partial records. | PASS | `appointment-booking.spec.ts` and `appointment_scheduling.test.sql`. |
| V04.04 | Reschedule to 10:00 a.m., try an occupied slot, and cancel. Query old and new slots and outbox jobs. | The move persists atomically, an occupied move preserves the old time, and cancellation frees the slot. Invalidate obsolete reminders. | Both freed slots reappeared. Staff displayed the changed time and cancellation without refresh. pgTAP confirmed the occupied move rolled back and both obsolete reminders were cancelled. | PASS | Chromium lifecycle and pgTAP outbox assertions. |
| V04.05 | Try patient check-in and completion, an invalid staff jump, the valid staff sequence, and timed no-show cases. | Patient staff-only calls return 403. Invalid changes conflict. Valid transitions persist. | Observed 403 for both patient calls, 409 for the staff jump, and successful confirmation, check-in, and completion. pgTAP also verified no-show timing and terminal states. | PASS | Chromium API and pgTAP transition assertions. |
| V04.06 | Open separate Harbor patient, Harbor staff, and Mesa staff Chromium sessions. Check event-stream tenancy and disposal, and exercise Realtime message RLS in pgTAP. | Authorized views update without reload. Cross-tenant and anonymous access are denied. Leaving a view closes its stream. | Harbor staff saw booking, move, and cancellation live, and the patient saw staff confirmation live. Mesa remained isolated. Cross-clinic and anonymous streams returned 403 and 401. RLS denied other topics and the browser closed its stream on navigation. | PASS | Chromium event-stream assertions and rollback message RLS tests. |
| V04.07 | `npm.cmd run test` and `npx.cmd --no-install supabase --workdir .cache/dentalflow-m04-local test db --local`. | Clinic-local boundaries and DST formatting are correct. Back-to-back half-open bookings succeed. | Six timezone assertions passed, including 23- and 25-hour days. The database distinguished both repeated-hour instants and allowed adjacent appointments. | PASS | `clinic-time.test.ts` and `appointment_scheduling.test.sql`. |
| M04.A | Verify loopback port 55322, run `supabase db reset --local` on the disposable project, then regenerate and compare TypeScript types. | All migrations and synthetic fixtures apply from empty. CLI output matches the working snapshot exactly. | All six migrations and the seed applied. The regenerated file matched byte for byte. | PASS | `Target: local stack (127.0.0.1:55322)` and exact generated-type comparison. |
| Q.01 | `npm.cmd run format:check`. | All matched files follow the configured format. | Exit 0. `All matched files use Prettier code style!` | PASS | Prettier output. |
| Q.02 | `npm.cmd run lint` and `npm.cmd run typecheck`. | Zero lint warnings or errors. Strict TypeScript passes. | Both exited 0. The Vue void-element rule matches Prettier. | PASS | ESLint with `--max-warnings=0` and Nuxt typecheck. |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat`, and review of new paths. | Scoped files follow the Vue, Nuxt, SQL, and test naming rules. | Reviewed 42 new milestone files, with zero whitespace issues. Existing Studio and authentication work was identified separately. | PASS | Git output and changed-file inventory above. |
| Q.04 | Independent review of the diff, locks and retry paths, RLS and streams, and redacted credential scan. | Readable implementation with tenant boundaries intact and no privileged values exposed. | `git diff --check` passed. The scan found zero private-value matches in 113 source files and 35 public assets. The Realtime bearer stays in Nitro. | PASS | Full source review, redacted scan counts, and browser and pgTAP authorization evidence. |
| Q.05 | `npm.cmd run test`, `npm.cmd run build`, `npm.cmd run test:e2e -- --workers=1`, and local pgTAP. | New and prior local verification pass. | 16 Vitest tests, 12 Chromium tests, and 229 pgTAP assertions passed. Nitro reported `Build complete!`. | PASS | Chromium reported `12 passed (37.8s)`. pgTAP reported `Files=3, Tests=229` and `Result: PASS`. |
| Q.06 | Review instructions, milestone PDF, tracker, README, and the browser and Studio walkthrough. | Documentation reflects the implemented API and contains observable evidence. | Documented all seven milestone checks, shared checks, decisions, file scope, and independent manual steps. | PASS | [Appointment scheduling and Realtime](appointments.md). |
| M04.M | Independent manual verification with the browser, PowerShell, and Studio. | The project owner confirms the walkthrough and expected results. | On 2026-12-13, the project owner reported that all walkthrough results matched expectations. | PASS | Project-owner confirmation in chat and [manual browser checks](appointments.md#manual-browser-checks). |

The owner confirmation updated only `docs/implementation-status.md`.

Earlier isolated regression runs encountered a stale Auth template mount after Nuxt regenerated
its build folder. Restarting the disposable stack from its stable test directory restored the
templates. The final run passed the original confirmation and recovery assertions. The cleanup
query reported `0:0:0` for test appointments, windows, and Auth users before the stack was stopped.

### 05 · Digital patient intake

[Milestone 05 specification](milestones/05_digital_patient_intake.pdf)

**State** · Complete. Local verification passed on `milestone-05/digital-patient-intake`. The project
owner confirmed the independent walkthrough on 2026-12-13.

**Dependencies** · 04, booked appointments and patient ownership  
**Completion criteria** · Deliver a multi-step synthetic intake with shared Zod validation, draft and submission APIs, immutable submitted versions, and an authorized staff queue with missing fields, review notes, corrections and audit events.

#### Implementation checklist

1. Review M01–M05 specs, the existing authorization contract, appointment composite key, lifecycle
   enums and prior evidence. Verify the M04 baseline using clean synthetic fixtures.
2. Define Zod contracts for personal and emergency contact information, appointment context,
   visit history, acknowledgments, bounded drafts and complete submissions.
3. Add authenticated transactions for draft creation, saves, resubmission and staff review.
   Serialize against appointment lifecycle changes. Verify stale revisions, idempotency,
   tenant ownership, preservation of prior JSONB, and task and audit rollback.
4. Connect the six intake endpoints to appointment cards, a patient wizard, version history,
   and the staff and administrator queues. Keep internal notes under a separate RLS policy.
5. Regenerate database types, exercise the actual database and browser, review the complete diff,
   and record the manual walkthrough, results and remaining owner confirmation.

#### Implementation and decisions

- The existing `intake_forms` JSONB and appointment/clinic/patient composite key back the
  workflow. The migration adds `under_review`, a concurrent edit revision, review timestamps,
  correction text and a latest-visible-version view. Incomplete drafts remain editable only
  while their appointment is eligible. A correction save adds the next version. Submitted
  JSONB remains unchanged. Cancellation closes patient writes and rescheduling preserves
  the relationship.
- Clinic-scoped RPCs enforce authorization and transitions even for direct Supabase invocations.
  Submission locks the appointment, validates the saved revision, writes one linked review task
  and records metadata-only audit events. Review decisions close that version's task. Staff
  notes use a separate table because patients retain table-level reads of their own forms.
  Queue entries represent the latest version visible to staff, so a private correction draft
  does not replace the prior staff-visible submission until the patient submits it.
- The default Docker database lacked the M04 scheduling functions and had additional demo rows.
  Its database run failed before implementation. A Nuxt process already occupied port 3000.
  The clean local QA stack used database port 55322, Studio 55323, and app port 3105. An initial
  baseline Chromium run exposed a mismatched local Auth site URL. Correcting the disposable
  configuration gave 12 existing Chromium tests, 229 pgTAP assertions and 16 unit tests passing.
  The original stack and its demo records were preserved. Historical M04 evidence above is
  retained, with the owner's completion statement treated as approval to start M05.
- The first combined browser run passed both intake tests and exposed two scheduling failures
  caused by the new test fixture creating visits without provider windows. Adding the windows and
  removing them during test cleanup restored the full suite. No scheduling assertion was changed.
  The raw generated snapshot retains one tool-generated whitespace-only line and is excluded
  from lint and format checks as specified in the shared coding standards.

#### Verification on 2026-12-12

PowerShell blocked the npm and npx script shims, so verification used the corresponding
`.cmd` launchers. All database and browser checks used the disposable local stack.

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V05.01 | `npm.cmd run test:e2e`, mobile intake workflow | Owner can resume an incomplete draft after reload | The form stayed in draft, the changed synthetic name persisted, and the appointment card reopened the saved version | PASS | Chromium at 375 px and rollback pgTAP owner assertions |
| V05.02 | Chromium Next and Submit actions and direct Nitro submit | UI and API reject missing fields with field messages | UI showed date and acknowledgment errors. Direct submit returned 400 with structured field errors | PASS | Chromium, Vitest schema cases and direct RPC validation |
| V05.03 | Submit valid fixture and open scoped staff queue | Staff see submitted version, appointment and original fields | Harbor staff found version 1 with the matching Demo cleaning appointment and complete-field status | PASS | Chromium exercised search, status filter and detail |
| V05.04 | Start review, request changes, resubmit and approve | Valid transitions succeed without prior submission changes | Version 1 remained changes requested. Version 2 was approved. Original JSONB and the staff-only note remained accessible to authorized staff | PASS | Chromium history, pgTAP JSONB equality and two closed tasks |
| V05.05 | Attempt edits to submitted and approved forms and race two saves | Out-of-workflow and stale writes are rejected | Writes returned 409. Concurrent saves returned one 200 and one 409. Repeated submit produced one version, one task and one audit event | PASS | Actual local API and pgTAP direct writes |
| V05.06 | Anonymous, unrelated patient and cross-clinic staff trials and audit inspection | Unauthorized access is denied and audit stores metadata only | Anonymous API returned 401, other-clinic calls returned 403/404, and same-clinic unrelated patient read/write attempts were denied. Patients could not approve or read private notes | PASS | Chromium API assertions and pgTAP roles, policies and audit scan |
| M05.A | `npx.cmd supabase --workdir <local QA> db reset --local`, `test db`, and `gen types typescript --local` | Reset and tests pass with matching regenerated types | Seven migrations and fixtures applied. Four SQL files and 284 assertions passed, including 55 intake assertions. Snapshot matched exactly | PASS | Loopback target 55322. `Result: PASS`. SHA-256 `ab82a8bbcefe07452f3551be6988ba5d2a7a410f7011755226a0be10051779c8` |
| M05.B | Local Studio health, constraint inspection and post-test fixture cleanup | Studio responds, composite key and intake RLS policies exist, browser fixtures are removed | Studio returned 200. One composite appointment reference and two intake policies found. Intake, note, linked task and test appointment and availability counts were zero. The disposable stack was stopped and removed | PASS | Local Studio on 55323, Postgres catalog, `0:0:0:0:0` cleanup query and the original stack still running |
| M05.M | Project owner follows the [independent manual walkthrough](intake.md#independent-powershell-browser-and-studio-verification) | Owner confirms browser, mobile, PowerShell and Studio results | On 2026-12-13, the project owner confirmed that they verified the intake walkthrough | PASS | Project-owner confirmation in chat |
| Q.01 | `npm.cmd run format:check` | Exit 0 with all supported files formatted | Exit 0 | PASS | `All matched files use Prettier code style!` |
| Q.02 | `npm.cmd run lint` and `npm.cmd run typecheck` | Exit 0 with strict types and no lint warnings | Both exit 0 | PASS | ESLint `--max-warnings=0`. Nuxt uses locked 3.21.11 |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat` and new-file inventory | Scoped paths and standardized names | Feature-branch working tree reviewed, including bracketed Nuxt routes and new SQL files | PASS | Changed-file inventory below |
| Q.04 | Review all changed files for whitespace, role boundaries, transactions and secrets | Maintainable milestone scope and no private values in source or public assets | Handwritten whitespace checks passed. The scan found zero exact private-value matches across 144 source files and 48 browser assets | PASS | Reviewed SQL grants, RLS and rollback. Raw generated types retain a whitespace-only line |
| Q.05 | `npm.cmd run test`, `npm.cmd run test:e2e`, `npm.cmd run build` and DB suite | Existing and new checks pass without skips | 29 Vitest tests, 14 Chromium tests and 284 database assertions passed. The production build completed | PASS | Chromium `14 passed (29.9s)`, including 12 pre-existing workflows and two intake flows. Nitro `Build complete!` |
| Q.06 | Review shared instructions, milestone PDF, README, tracker and local verification guide | Instructions and actual evidence agree | API, lifecycle, database and independent verification steps documented. Independent status and blockers recorded separately | PASS | [Digital patient intake guide](intake.md) |

#### Changed files

- `README.md`, `nuxt.config.ts`, `docs/intake.md`, and `docs/implementation-status.md`.
- `components/AppointmentBoard.vue`, `AppointmentCard.vue`, `AppointmentIntakeLink.vue`,
  `ClinicDashboard.vue`, `IntakeDetail.vue`, `IntakeFormSummary.vue`, `IntakeReviewActions.vue`,
  `IntakeReviewQueue.vue`, and `PatientIntakeForm.vue` under `components/`.
- `composables/useIntakeForm.ts`, and `index.vue` and `[id].vue` under each of
  `pages/patient/intake/`, `pages/staff/intake/`, and `pages/admin/intake/`.
- `server/api/appointments/index.get.ts` and the six handlers under `server/api/intake/`.
- `server/services/appointment.service.ts`, `server/services/intake.service.ts`,
  `server/utils/auth-request.ts`, `server/utils/intake-request.ts`, `shared/appointment.ts`,
  `shared/intake.ts`, `shared/intake-fields.ts` and `shared/intake.schema.ts`.
- `supabase/migrations/20261212000700_add_digital_patient_intake.sql`, generated
  `types/database.types.ts`, `supabase/tests/database/digital_patient_intake.test.sql`,
  `tests/support/intake-fixture.ts`, `tests/unit/intake.schema.test.ts`, and
  `tests/e2e/patient-intake.spec.ts`.

The owner confirmation updated only `docs/implementation-status.md`.

#### Functional recheck on 2026-12-12

- The existing app on port 3000 pointed to the local database on port 54322, which lacked the two
  scheduling migrations and the intake migration. A dry run identified only versions 005–007.
  Applied those three with `npx.cmd supabase db push --local`. Row fingerprints matched before
  and after for two clinics, eight profiles, five patients, four appointments and two tasks.
  Chromium verified patient appointments and intake, the staff queue, and anonymous and
  cross-clinic denial on the running app.
- Starting the Windows production bundle initially failed with `ERR_INVALID_ARG_VALUE` because
  a development icon template was picked up by the build while the dev server was running.
  `nuxt.config.ts` now places development output in `.cache/nuxt-dev`, separate from the
  production build directory. Rebuilt with the app on port 3000 active and started the resulting
  Nitro server on port 3107. Chromium verified the 375 px form, validation, save and reload, secure
  HTTP-only session cookies, absence of draft content from the initial HTML, staff draft
  isolation, and 401/403 access denials. No page errors were observed.
  [Related Nuxt Icon issue](https://github.com/nuxt/icon/issues/354)
- Formatting, lint, strict typecheck, 29 Vitest tests and the production build passed.
  The clean local regression stack passed all 284 database assertions and the Chromium suite
  reported `14 passed (32.4s)` on the final run. Regenerated database types matched exactly.
- The browser recheck surfaced a Nuxt UI loading icon from an uninstalled Lucide collection.
  The intake start and save controls now show text while requests are pending. Chromium verified
  both messages in the production build with delayed requests against the local database.

### 06 · Private document storage and jobs

[Milestone 06 specification](milestones/06_private_document_storage_and_jobs.pdf)

**State** · Local automated verification passed on
`milestone-06/private-document-storage-and-jobs`. Independent project-owner verification is pending.

**Dependencies** · 05, plus Storage authorization and document/job schema  
**Completion criteria** · Create private patient and knowledge buckets, validate supported 10 MB uploads and protect access with short-lived signed URLs. Persist metadata and a durable leased job, support cleanup, controlled deletion and retries, and provide the staff original-file view and extraction placeholder.

#### Implementation checklist

1. Review the milestone and dependency specs, previous evidence, Git, installed Nuxt 3, migrations,
   generated types, Storage config and authorization. Re-run the 29 unit, 284 database and 14
   Chromium baseline checks on an isolated local stack.
2. Create private buckets in a migration and reuse the existing document, job and extraction
   tables, tenant foreign keys and indexes. Add hidden upload and deletion states, bounded file
   validation, generated paths, idempotent requests and transactional job publication.
3. Add signed links, ownership and clinic checks, audit metadata, storage reconciliation, and
   role-authorized deletion and retry. Enforce short link expiry and a local-only upload design.
4. Add atomic due-job claims, expiring lease fencing, bounded retry and mock worker outcomes.
5. Connect the patient, staff and administrator portals. Show the staff original beside the mock
   extraction placeholder. Add unit, rollback SQL and real Storage/Chromium coverage.
6. Apply the migrations from an empty disposable local database, regenerate types, verify the full
   suite and audit the changes. Provide separate independent verification instructions.

#### Implementation and decisions

- Migrations 008 and 009 reuse the existing `documents` and `document_jobs` tables. Both buckets
  are private and limited to 10 MiB. The patient bucket accepts PDF, PNG, JPEG and UTF-8 TXT.
  The knowledge bucket accepts PDF and text and has no browser-facing permissions in this
  milestone. The patient Storage policy preserves tenant-scoped listings and gates file transfers
  through the authorized Nitro service.
- Upload uses a clinic/patient/generated UUID path. A hidden reservation survives a failed file
  transfer or finalization. Successful finalization publishes metadata and one job atomically.
  Eligible deletion hides the row first, removes the exact object, and purges database records
  after the object is gone. A local recovery worker handles interrupted operations in batches or
  by exact document UUID. Existing documents without upload metadata keep their read
  compatibility.
- The document service provides upload, list, detail, signed download, deletion and retry at
  `/api/documents` and its ID routes. The patient, staff and administrator portals include
  `/patient/documents`, `/staff/documents` and `/admin/documents`. The staff view provides a
  linked original for browsers that block embedded PDFs. The upload gate requires loopback app
  and Supabase addresses plus a server-only Storage key.
- PostgreSQL `FOR UPDATE SKIP LOCKED` claims due or recoverable jobs. A claim increments the attempt
  used to fence stale workers. Three attempts are allowed by default, with exponential backoff and
  a 15-minute cap. Same-clinic staff can authorize one final attempt after failure. Mock success
  sets `review_required` and leaves extraction and approval for Milestone 07. The mock and cleanup
  worker runs on demand through a local TypeScript command.

#### Verification on 2026-12-13

The existing port 3000 listener was preserved. Verification ran on a disposable Supabase stack at
API port 56321 and Postgres port 56322, with Nuxt on port 3106. PowerShell blocked the npm script
shims, so commands used `npm.cmd` and `npx.cmd` where required.

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V06.01 | Chromium uploads PDF, PNG, JPEG and TXT and checks Postgres and Storage | One ready document, one private object and one pending job per file | All four returned 201 and each generated a distinct UUID, private object and pending job. The 375 px patient workflow downloaded the original PNG bytes | PASS | First two tests in `document-storage.spec.ts` |
| V06.02 | Invalid uploads and database/Storage checks | Empty, unsupported, oversize, mismatched and unsafe filenames rejected with no extra objects or records | Oversize returned 413. Other invalid cases returned 400. Exactly four valid metadata rows and zero orphans remained. Storage separately rejected an oversize upload and a MIME outside its allowlist | PASS | `document-storage.spec.ts` and `document.schema.test.ts` |
| V06.03 | Nitro and direct Storage access with anonymous, patient and staff sessions | Tenant isolation, authorized download and short expiry | Anonymous, unrelated Harbor patient and Mesa staff requests returned 401, 404 and 403 as appropriate. Direct public access, signing and writes were denied. The authorized five-second Nitro link returned the original bytes and expired | PASS | Browser security assertions and rollback SQL |
| V06.04 | Force job creation failure after actual Storage upload and run recovery | Failed finalization stays hidden and the exact object can be recovered | Finalization hit SQLSTATE 23505. Patient detail returned 404 while the tracked object still existed. Recovery removed one object, the reservation and the conflicting job | PASS | Browser recovery test and pgTAP rollback assertions |
| V06.05 | Concurrent PostgreSQL claims and simulated worker lease expiration | Only one worker claims. Expired lease is recoverable, old worker is fenced and the final expiry is terminal | Simultaneous claims returned zero and one row. Reclaim incremented the attempt, the stale completion returned false and the expired final attempt became failed | PASS | Browser concurrency and pgTAP job tests |
| V06.06 | Replay upload, exercise mock failure/success, retry and inspect durable rows | One active job, stable key, finite retries and zero mock extractions | Replays returned 200 and the same ID. Staff requeued the same job and a second retry returned 409. Temporary failures respected backoff and attempt limits. Mock completion created zero extraction rows | PASS | Browser retry and pgTAP lifecycle assertions |
| V06.07 | Review the hosted upload gate and run its unit test | Remote app hosts and hosted Supabase targets cannot accept uploads | The gate rejected a remote host with loopback Supabase and a hosted Supabase URL with a loopback app host. Deployment was outside this check | PASS | `documentUploadTargetAllowed` in `server/utils/document-config.ts` and its Vitest test |
| M06.A | Local `supabase db reset --local`, `gen types typescript --local` and Studio health | Clean migration replay and exact generated types | Local reset applied nine migrations and the fixtures. Regenerated contents matched byte for byte. Studio returned 200 | PASS | Loopback target 56322. Generated SHA-256 `b59a301d61842148930087cd1b4e47a963db5026666662640109543e8e9e371a` |
| M06.B | Eligible portal deletion, interrupted deletion and exact-object cleanup | Metadata, job and object disappear together or a hidden row remains recoverable | Owner deletion returned 200 and removed the object and job. Interrupted deletion stayed hidden, refused metadata purge while its object existed and recovered through the worker. The final cleanup query returned `0\|0\|0\|0\|0` for documents, jobs, objects, test users and document audit events | PASS | Browser consistency assertions and post-suite local query |
| M06.M | Project owner follows the independent PowerShell, Studio and browser walkthrough | Owner confirms the observable behavior and expected results | Independent confirmation pending | BLOCKED | [Verification walkthrough](documents.md#independent-powershell-vs-code-studio-and-browser-verification) |
| Q.01 | `npm.cmd run format:check` | Exit 0 and formatted matched files | `All matched files use Prettier code style!` | PASS | Prettier output |
| Q.02 | `npm.cmd run lint` and `npm.cmd run typecheck` | Exit 0 with strict types and zero lint warnings | Both exited 0 | PASS | ESLint `--max-warnings=0` and Nuxt 3 typecheck |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat`, review untracked paths | Standardized names and milestone-only changes | Reviewed 37 changed and new paths, including the generated snapshot and bracketed Nuxt routes | PASS | Inventory below and Git output |
| Q.04 | Full diff review and redacted source and browser asset scan | Tenant boundaries, readable code and no secret values or private fixture files | Reviewed grants, object states, write authorization, lock ordering and retry bounds. Exact private values matched zero of 37 changed files and zero of 55 public assets. No private config name appeared in public assets | PASS | `git diff --check`, source inspection and redacted scan |
| Q.05 | `npm.cmd run test`, `npm.cmd run build`, `npm.cmd run test:e2e -- --workers=1`, `npx.cmd supabase test db --local` | New and prior checks pass without skips | 51 Vitest tests, 336 pgTAP assertions and all 17 Chromium tests passed. Nitro reported `Build complete!`. A separate smoke test used the production bundle with a secure session, mobile upload 201, signed download 200 and deletion 200 | PASS | Four Vitest files, five pgTAP files and `Result: PASS`, Chromium `17 passed (1.3m)`, production loopback port 3118 |
| Q.06 | Review mandatory instructions, README, verification guide and tracker | Routes, setup, decisions and recorded check evidence agree | Verified the endpoint table, branch scope, fixture generator, local setup and separate owner confirmation | PASS | [Document guide](documents.md) |

#### Changed files

- Configuration and documentation: `.env.example`, `nuxt.config.ts`, `playwright.config.ts`,
  `README.md`, `docs/documents.md` and `docs/implementation-status.md`.
- Portal: `components/ClinicDashboard.vue`, `DocumentDetail.vue`, `DocumentPortal.vue` and
  `DocumentUploader.vue`. Role routes are `pages/patient/documents.vue`,
  `pages/staff/documents.vue` and `pages/admin/documents.vue`.
- Endpoints in `server/api/documents/`: `index.get.ts`, `index.post.ts`, `[id].get.ts`,
  `[id].delete.ts`, `[id]/download.get.ts` and `[id]/retry.post.ts`.
- Services and validation: `server/services/document.service.ts`, `document-storage.service.ts`
  and `document-job.service.ts`, `server/utils/document-config.ts`, `document-file.ts` and
  `document-request.ts`, `shared/document.schema.ts`, `shared/document.ts`,
  `utils/document-request-message.ts` and `scripts/process-documents.ts`.
- Data and tests: `supabase/migrations/20261212000800_add_private_document_storage.sql`,
  `supabase/migrations/20261212000900_add_document_job_lifecycle.sql`,
  `types/database.types.ts`, `supabase/tests/database/clinic_authorization.test.sql`,
  `supabase/tests/database/private_documents.test.sql`, `tests/e2e/document-storage.spec.ts`,
  `tests/support/document-fixtures.ts` and `tests/unit/document.schema.test.ts`. The prior
  authorization test uses the migrated buckets and retains its existing assertions.

Initial browser runs exposed ambiguous selectors during route navigation and incomplete synthetic
Auth fixture cleanup. The final run passed after scoping the checks to the correct elements and
removing the fixture’s dependent identity rows. The independent owner check remains open.
The disposable verification stack was stopped after the production smoke and a zero-residue check.

#### Regression recheck on 2026-12-13

Rechecked commit `8480cfd` on a fresh disposable local Supabase stack (API port 58321,
Postgres port 58322) with synthetic fixtures and mock processing. The regular development stack
stayed running. Dev Chromium used port 3118 and the production smoke used port 3119.

| ID | Status | Recheck evidence |
| --- | --- | --- |
| V06.01 | PASS | `document-storage.spec.ts` uploaded PDF, PNG, JPEG and TXT and asserted one ready metadata row, private object and pending job per file. |
| V06.02 | PASS | The same suite rejected oversize, mismatched, unsafe-name and unsupported uploads and verified no extra metadata or objects. |
| V06.03 | PASS | Browser/API and pgTAP checks denied anonymous and out-of-scope access. An authorized link served matching bytes and expired after the configured five seconds. |
| V06.04 | PASS | The browser test forced finalization rollback after the Storage upload. The reservation stayed hidden and targeted recovery removed the exact object and rows. |
| V06.05 | PASS | Browser integration and pgTAP verified a single concurrent claim, expired-lease recovery, stale worker fencing and terminal failure at the attempt limit. |
| V06.06 | PASS | Replay returned the same document, staff retry reused the existing job and key, a second retry returned 409, and mock completion left zero extraction rows. |
| V06.07 | PASS | The upload gate unit check rejected a remote app host and a hosted Supabase URL. Verified locally. |
| M06.A | PASS | Fresh `supabase start` applied all nine migrations and seeded the database. `pg_isready` accepted connections, Studio and Auth health returned HTTP 200, and `supabase gen types typescript --local` matched the committed types byte for byte after writing the CLI output as UTF-8 with LF. |
| M06.B | PASS | Deletion and interrupted removal passed. After the first browser suite, residue counts for documents, jobs, patient Storage objects, document test users and document audit events were all zero. After the production smoke and second suite, the first four counts were still zero and four production audit events remained until teardown. The worker reported `idle` and cleanup reported `0 remain for recovery`. |
| M06.M | BLOCKED | Independent project-owner confirmation is pending. This recheck provides Codex evidence for owner review. |
| Q.01 | PASS | `npm.cmd run format:check` exited 0 with `All matched files use Prettier code style!`. |
| Q.02 | PASS | `npm.cmd run lint` and `npm.cmd run typecheck` exited 0. Installed Nuxt was `3.21.11`. |
| Q.03 | PASS | Initial Git status was clean. Reviewed the 37 milestone paths, including Nuxt bracketed routes, services and ordered migrations. The recheck changed only this tracker. |
| Q.04 | PASS | Reviewed the milestone diff and ran `git diff HEAD^ HEAD --check`. A redacted scan found zero matches for private local values in 37 milestone files and zero matches for private values or Storage secret configuration names in 55 public build assets. |
| Q.05 | PASS | `npm.cmd run test` passed 51 tests in four files. `npm.cmd run build` reported `Build complete!`. Local `supabase test db --local` reported `Files=5, Tests=336` and `Result: PASS`. Chromium passed all 17 with one worker (1.1 min) and with the default five workers (31.4 s). A separate production Chromium smoke verified a secure session, keyboard upload at 375 px (201), a no-store signed link (200), matching downloaded bytes and deletion (200). |
| Q.06 | PASS | Compared the milestone PDF, shared instructions, README and document guide. Recorded local results and the pending owner check. |

Stopped the disposable stack without backup after verification. Milestone 07 remains pending
approval.

#### Codex walkthrough of the manual checks on 2026-12-13

Executed the [Milestone 06 manual walkthrough](documents.md#independent-powershell-vs-code-studio-and-browser-verification)
using separate Chromium sessions, the documented PowerShell commands and a fresh disposable
local Supabase stack. Reused the installed dependencies and verified the Chromium installation.
Nuxt ran on port 3108. Supabase API, Studio and the local email inbox ran on ports 57321, 57323
and 57324. The database suite passed all 336 assertions.

| Walkthrough step | Status | Observed result |
| --- | --- | --- |
| Patient upload and keyboard access | PASS | PDF, PNG, JPEG and TXT each returned 201 and displayed Queued. At 375 px, Tab focused Upload document, Enter submitted it, and the form, list and detail fit the viewport. |
| Invalid uploads | PASS | Unsupported SVG, oversized TXT and mismatched PNG each showed the expected message. Four documents and four objects remained. |
| Signed download | PASS | The downloaded PNG matched the fixture bytes. A separate signed-out session received HTTP 200 with matching bytes from the signed link and HTTP 400 on a fresh request after 12 seconds with the documented 10-second lifetime. |
| Harbor staff and admin preview | PASS | Both roles found the document by filename and saw the patient, MIME type, timestamp and Queued status. The PNG rendered beside the extraction placeholder. The uploader and owner delete controls were absent. |
| Access boundaries and confirmation | PASS | Signed-out Nitro access returned 401. Mesa patient and staff got 403 against Harbor, and Mesa staff got 404 with the Mesa clinic ID. Unsigned public Storage returned 400. A fictional patient registered for Harbor, confirmed through the local inbox and received 404 for the other patient's document. |
| Patient deletion | PASS | Queued TXT deletion returned 200. Counts for its document, job and object were `0\|0\|0`. |
| Studio Storage and SQL Editor | PASS | Both buckets were private and displayed the expected size and MIME limits. UUID-named objects appeared under the clinic and patient folders. All eight read-only queries in the guide ran in Studio. Database inspection confirmed unique object and job keys, composite foreign keys, the partial active-job index, and audit columns limited to event metadata. |
| PowerShell upload replay | PASS | Two `Invoke-WebRequest` uploads using the same key returned `201`, `200` and matching bodies. The database returned `1\|1\|1\|pending` for the document, object and job. The patient portal deleted the replay fixture with HTTP 200. |
| Failure, staff retry and mock success | PASS | Worker CLI ran temporary and permanent outcomes. The first deferred the pending job and the second moved it to failed. Staff queued a retry in the UI, the worker completed it, and a repeat returned idle. The portal displayed Ready for review. The same job key remained after three attempts, and there were zero extraction rows. |
| Crash and lease expiry | PASS | Worker CLI returned `lease_left_active`, then `idle`, then `success` after the lease expired. The job was succeeded and the document was ready for review after two attempts. |
| Concurrent claim, interrupted upload and cleanup | PASS | `npm.cmd run test:e2e -- --workers=1 document-storage.spec.ts` reported `3 passed (26.8s)`. The suite exercised concurrent claims, finalization rollback and exact-object recovery. The follow-up cleanup command reported `Document cleanup removed 0; 0 remain for recovery.` |
| Disposable teardown | PASS | `supabase --workdir .cache/dentalflow-documents-manual stop --no-backup` reported that the manual project stopped. The regular local project remained running. |
| M06.M owner confirmation | BLOCKED | Codex completed the walkthrough above. Project-owner confirmation remains pending. |

Only this tracker changed. `npm.cmd run format:check` passed. Milestone 07 remains pending approval.

#### Owner-requested walkthrough recheck on 2026-12-13

Codex repeated the local walkthrough using synthetic fixtures, the current Milestone 09 checkout,
and a disposable Supabase project. The project API, Studio and Nuxt used loopback ports 57321,
57323 and 3108.

| Check | Status | Observed result |
| --- | --- | --- |
| Local database | PASS | `supabase test db --local` reported `Files=8, Tests=441` and `Result: PASS`. |
| Browser and private Storage | PASS | Four supported files uploaded. SVG, oversized TXT and mismatched PNG were rejected without extra rows. Keyboard upload worked at 375 px. The signed PNG matched the fixture bytes, and an uncached request failed after expiration. Harbor staff and admin previewed the PNG. Signed-out, cross-clinic, unrelated same-clinic and unsigned Storage requests were denied. The unrelated Harbor patient confirmed signup through the local inbox. |
| Studio and PowerShell | PASS | Six read-only queries returned their expected results in Studio. `Invoke-WebRequest` replay returned `201`, `200` and `True` with one matching document, object and pending job. Deleting the queued JPEG returned `200` and removed its document, object and job. |
| Worker and recovery | PASS | The CLI reported temporary and permanent failures, then succeeded after a staff retry. A repeat returned idle. The same job key persisted after three attempts with zero extraction rows. Crash simulation left an active lease, a second claim returned idle, and the worker recovered after expiry with two attempts. |
| Document Chromium suite and recovery sweep | PASS | The full `document-storage.spec.ts` run reported `3 passed (2.2m)`. The suite used its five-second signed-link setting and a 150-second test timeout after early runs hit the manual walkthrough's ten-second link setting and the cold dev server's default timeout. The CLI reported `Document cleanup removed 0; 0 remain for recovery.` |
| Disposable teardown | PASS | `supabase stop --no-backup` reported `Stopped supabase local development setup.` for `dentalflow-ai-documents-owner-run`. Docker still listed the regular `supabase_db_dentalflow-ai` container. |
| M06.M owner confirmation | BLOCKED | The owner requested that Codex perform the walkthrough. Independent project-owner confirmation is pending. |

### 07 · AI extraction and human review

[Milestone 07 specification](milestones/07_ai_extraction_and_human_review.pdf)

**State** · Implemented. Local mock checkpoint on `milestone-07/ai-extraction-and-human-review`.
Live provider verification and independent owner confirmation are pending.

**Dependencies** · 06, private storage and leased document jobs, with the task table from 02  
**Completion criteria** · Implement typed OpenAI, Claude fallback and deterministic mock adapters, bounded parsing and structured validation. Process jobs through an authenticated Edge Function, retain original results and model metadata, and require authorized human correction and approval.

#### Implementation checklist

1. [x] Read the approved specification and Milestones 06 and 01, shared standards and previous
   evidence. Review the document, queue, extraction, intake, patient, clinic, membership, task and
   audit contracts. Reconfirm the predecessor on a clean local stack.
2. [x] Add worker-compatible provider contracts, labeled deterministic fixtures, verified private
   file metadata, bounded document preparation and versioned structured output.
3. [x] Configure OpenAI and Claude over their documented APIs. Add token preflights, timeouts,
   validated fallback and durable job, clinic and application budget reservations.
4. [x] Add authenticated Edge processing using the existing lease/claim RPC. Fence stale workers
   and commit one original extraction, one linked task and job/document state atomically.
5. [x] Extend the existing staff and administrator document pages and patient status. Add validated
   correction, clarification, rejection and approval, revision checks and review history.
6. [x] Regenerate database types, execute synthetic Edge, database and browser tests, review the
   changes and document local and separately authorized smoke-test procedures.
7. [ ] Obtain separate approval and run one live OpenAI and one live Claude smoke test. Record
   independent owner confirmation before marking the milestone complete.

#### Architecture and scope

- The owner confirmed Milestones 01–06 complete when authorizing this work. The regular local
  database lacked Milestone 06 objects and had additional fixture data. Clean baseline checks
  used a disposable stack at API port 59321 and database port 59322, with Chromium on app port
  3107. The baseline passed 51 unit tests, 336 pgTAP assertions and all 17 Chromium tests.
- `process-document` consumes the existing queue on demand. The dedicated worker secret is
  checked in the function. The worker verifies the generated private path, MIME, size, hash and
  signature, plus PDF page limits and image dimensions. TXT is decoded locally, and eligible
  PDFs including scans and images are passed to provider-native visual inputs. The deterministic
  mock extracts labeled TXT and reports missing values for visual inputs. Visual field accuracy
  and account access to the documented models require live evidence.
- The provider code uses OpenAI Responses and Anthropic Messages over HTTPS. Prompt
  `intake-admin-v1` and schema `intake-extraction-v1` define the extraction. Zod checks dates,
  contact formats and nullable fields. Text evidence is checked against the source and missing
  flags are derived from nulls. Fallback and transient retries consume a reserved attempt each.
  Unavailable usage remains null. No paid calls ran during local checks.
- The migration adds worker usage, separate review history, task linkage and extraction
  metadata while retaining the original result and the existing private bucket and lease.
  Prior mock successes without results requeue once. An authenticated client can read only its
  authorized clinic's extraction data as staff/admin. Nitro validates review input and uses an
  existing trusted client to run the narrow review RPC, which checks the reviewer, clinic and
  revision. Patient records and submitted intake versions are outside that transaction.
- The [extraction and review guide](extraction-review.md) documents the two extraction API
  methods, existing queue and signed-file routes, exact local settings, synthetic accounts,
  PowerShell, Studio and browser walkthrough, and separate live smoke tests. Review approval
  requires a verified patient name and visit reason. The document dashboard exposes the queue
  via the existing status filter. Provider call history is available in Studio.

#### Changed files

- `.env.example`, `package.json`, `package-lock.json`, `supabase/config.jsonc`,
  `supabase/functions/deno.json`, and generated `types/database.types.ts`.
- `supabase/functions/process-document/index.ts` and `supabase/functions/_shared/` modules
  `ai-config.ts`, `ai-provider.ts`, `document-preparation.service.ts`, `document-signature.ts`,
  `extraction.service.ts`, `http-ai.provider.ts`, `intake-extraction.prompt.ts`,
  `intake-extraction.schema.ts` and `mock-ai.provider.ts`.
- `supabase/migrations/20261213000100_add_document_extraction_and_review.sql`,
  `server/api/documents/[id]/extraction.get.ts`, `extraction.post.ts` in the same directory,
  `server/services/extraction-review.service.ts`, `server/utils/document-file.ts`,
  and `shared/document.ts`.
- `components/DocumentDetail.vue`, `DocumentPortal.vue` and `ExtractionReviewPanel.vue`.
- `supabase/tests/database/document_extraction.test.sql`, `tests/unit/document-extraction.test.ts`,
  `tests/e2e/extraction-review.spec.ts`, `tests/support/extraction-fixtures.ts`, `README.md`,
  `docs/documents.md`, `docs/extraction-review.md` and this tracker.

#### Verification on 2026-12-13

Windows used the npm and npx `.cmd` launchers. All verification used fictional fixtures or
injected provider responses. No hosted services or billable calls were used.

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V07.01 | Chromium upload and real local mock Edge invocation | Complete fixture matches fields and enters review | Mock output matched the fixture. Document/extraction entered `review_required` and job `succeeded` | PASS | `extraction-review.spec.ts` and `document-extraction.test.ts` |
| V07.02 | Incomplete and contradictory TXT fixture | Nulls and flags match ground truth | Phone and email stayed null. The conflicting phone was flagged and the embedded instruction generated no field value | PASS | Same Chromium and Vitest suites |
| V07.03 | Inject malformed JSON, timeouts and transient errors, plus a database settlement check | Bound retries, fallback and visible failure | Malformed output attempted primary once then fallback. Transient primary and timeout fallback each ran twice at the test configuration. The database recorded `pending:timeout` and denied premature retry | PASS | `document-extraction.test.ts` and pgTAP |
| V07.04 | Call worker simultaneously and repeat, then attempt stale/duplicate settlement | Exactly one durable extraction and task | Concurrent calls returned `idle` and `review_required`. Repeat was idle. pgTAP fenced stale and duplicate settlement and found one task | PASS | Chromium against real local Edge, Storage and Postgres, plus pgTAP |
| V07.05 | Upload a file above worker cap. Prepare supported formats and reject corrupted, unsupported and over-page fixtures | Safe rejection without stranded jobs | A valid PDF reached review through the local Edge runtime. Oversized TXT became `failed:document_limit` at processing. Invalid types, signatures, PDF structure and excess pages failed in unit tests | PASS | Chromium and 21 added Vitest tests |
| V07.06 | Compare source, correct and approve as staff in Chromium. Test save/clarify/reject in pgTAP | Preserve original and update verified state with audit | Original JSON matched before/after. Correction, reviewer history, completed task and audit event persisted. Patient saw Reviewed and the private note was absent. Patient records and intake counts matched. Stale changes returned 409 | PASS | Chromium at 375 px, keyboard focus assertion and pgTAP |
| V07.07 | Test worker without secret, signed-out, patient and Mesa review access, RLS and secret scans | Requests denied and sensitive data remains private | Unauthenticated worker and signed-out extraction returned 401. Patient and other-clinic staff reads and writes returned 403. Direct client mutations were denied. Worker log and build scans returned zero private matches | PASS | Chromium, pgTAP, and redacted source/asset/log scans |
| V07.08 | Run one authorized OpenAI and one Claude smoke test | Actual model, validation, latency, usage and cost observed | Live permissions and private credential setup are pending. No live requests or vendor metrics | BLOCKED | [Opt-in procedure and estimates](extraction-review.md#separately-authorized-live-provider-smoke-tests) |
| Q.01 | `npm.cmd run format:check` | Clean formatting | Exit 0 and `All matched files use Prettier code style!` | PASS | Prettier |
| Q.02 | `npm.cmd run lint`, `npm.cmd run typecheck`, Deno 2.1.4 check | Zero lint/type errors | All exited 0. Deno checked the Edge entry point using the same Deno version as the local runtime | PASS | ESLint, Nuxt, `npx.cmd --yes deno@2.1.4 check --no-lock --config supabase/functions/deno.json supabase/functions/process-document/index.ts` |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat` and per-file untracked stats | Scoped files and standard names | Reviewed 33 changed paths including existing tracker edits, routes, worker modules, tests and ordered SQL | PASS | Changed-file inventory above |
| Q.04 | Review the diff and new sources, run `git diff --check` and redacted secure-data scans | Maintainable scope and no leaked values | Whitespace check passed. Zero current local private-value matches across 209 source paths and zero private-value/name matches in 56 public build files. Zero matches for synthetic content or known private values in Edge logs | PASS | Local filesystem and Docker log scans |
| Q.05 | `npm.cmd run test`, `npm.cmd run build`, `supabase db reset --local`, `supabase test db --local`, and `npm.cmd run test:e2e -- --workers=1` | Build and regression checks pass | 72 Vitest tests, 370 database assertions and 18 Chromium tests passed. Build completed. All ten migrations applied and regenerated types matched exactly | PASS | Vitest, Nitro, pgTAP, Chromium and locked CLI |
| Q.06 | Compare the milestone PDF, shared instructions, README, guide and tracker | Instructions and verification evidence agree | Recorded all check statuses, setup, limits, architecture, manual procedures and external blockers | PASS | [Extraction and review guide](extraction-review.md) and this record |
| M07.M | Independent owner walkthrough | Owner confirms the local flow | Codex exercised the full local walkthrough below. Independent owner confirmation remains pending | BLOCKED | [PowerShell, VS Code, Studio and browser guide](extraction-review.md#free-local-verification-in-powershell-vs-code-and-the-browser) |

The first worker failure uncovered a legacy failure-code constraint. The migration now accepts
the new sanitized codes and preserves the earlier ones. The database was recreated on the
disposable stack before the passing verification. The final Chromium run took 1.2 minutes.
Cleanup found zero remaining documents, patient Storage objects, jobs, extractions, extraction
review tasks or provider-usage rows. The disposable stack was stopped without backup, and the
regular local stack remained running. Work is uncommitted on the Milestone 07 branch.

#### Codex walkthrough of the manual checks on 2026-12-13

Exercised the documented controls in Chromium with separate patient, staff, administrator and
other-clinic staff sessions. The disposable Supabase stack used API port 59321, Postgres port
59322 and Studio port 59323. Nuxt ran on port 3107. All uploads were fictional.

| Procedure | Status | Observed result |
| --- | --- | --- |
| Clean setup and mock startup | PASS | `npm.cmd ci` installed 1,008 packages and generated Nuxt types in an isolated copy. A fresh local stack applied all ten migrations. Supabase served the mock function using Edge Runtime 1.81.0 and Nuxt 3.21.11 served the app on port 3107. Git ignored both environment-file paths. |
| Patient uploads, PowerShell invocation and refresh | PASS | Three browser TXT uploads showed Queued and worked with Enter. The complete and ambiguous fixtures entered review. A repeat returned `idle`, a call without the worker secret returned 401, and patient refresh displayed Awaiting staff review. |
| Worker size limit | PASS | A 3 MiB upload fit the upload limit, then settled with `document_limit`. Postgres showed a failed job with no extraction or review task. The patient saw the generic failure message. |
| Staff and administrator review queue | PASS | Both Harbor roles opened the mock extraction. The staff queue excluded the failed file. The signed original returned the same bytes as the uploaded fixture, and the expected fields and evidence appeared. At 375 px, the page fit horizontally and Tab moved from Patient name to Date of birth. |
| Save, approve, clarify and reject | PASS | Saving a correction retained review-required status. Approval saved the correction and note, preserved original JSON, completed the task, and refreshed the patient view to Reviewed. The ambiguous fixture showed a null phone and email, flagged the phone, required a clarification note, then supported rejection. Its task was cancelled and the patient could not see the notes. |
| Unauthorized access | PASS | The patient and Mesa staff received 403 against Harbor's extraction route. With Mesa's own clinic ID, extraction and download returned 404 for the Harbor document. |
| Supabase Studio SQL Editor | PASS | All four guide statements ran in Studio. For the approved fixture they returned one extraction, two review events, six audit rows, and zero paid-provider usage rows. |
| Controlled provider failures and database verification | PASS | The focused Vitest command passed all 21 tests. Local pgTAP passed all 370 assertions, including budget denial, lease fencing and review access. |
| Full browser regression | PASS | Stopped the verification Nuxt instance and ran `npm.cmd run test:e2e -- --workers=1` against the mock Edge Function. All 18 Playwright tests passed in 1.2 minutes. |
| Disposable teardown | PASS | Stopped the disposable Supabase project without backup, including all three manual test documents and their related records. The regular local database and app on port 3000 were still running. |

The local manual walkthrough passed. Live OpenAI and Claude checks and independent owner
confirmation remain pending. This recheck changed only this tracker.

### 08 · Grounded RAG patient assistant

[Milestone 08 specification](milestones/08_grounded_rag_patient_assistant.pdf)

**State** · Implemented locally. Paid-provider verification and independent owner confirmation are pending.

**Dependencies** · 07 and tenant authorization, published knowledge and an embedding adapter  
**Completion criteria** · Seed about 30 fictional policy articles. Ingest and publish safely with pgvector and full-text search, combine results with reciprocal rank fusion, and validate citations. Provide authorized chat with quotas, safe rendering, abstention and staff escalation.

#### Preflight on 2026-12-13

The Milestone 08 request states that Milestone 07 is complete. The Milestone 07 verification
record still lists V07.08 (live OpenAI and Claude smoke tests) and M07.M (owner confirmation) as
BLOCKED. The Milestone 08 PDF requires resolving predecessor blockers before implementation.
The existing Milestone 07 worktree includes uncommitted files. This preflight changed only the
tracker.

- `npm.cmd ls nuxt` resolved Nuxt 3.21.11. Formatting, lint, type checking and the production build
  passed. Vitest reported 72 passing tests across five files.
- A disposable local Supabase project applied all ten existing migrations and the synthetic seed.
  `supabase test db --local` passed all 370 assertions across six files. Generated TypeScript
  types matched the workspace snapshot. The disposable project was stopped without backup.
- The regular local database has seven of the ten existing migrations. It was inspected read-only
  and left running. No paid provider requests were made. The preflight did not repeat the browser
  run recorded under Milestone 07.

#### Planned implementation sequence

1. Resolve the predecessor verification entries, preserve the Milestone 07 work, and start the
   Milestone 08 feature branch.
2. Add the fictional policy catalog, versioned ingestion state and pgvector migration. Keep clinic
   foreign keys and enforce current-version publication in RLS and retrieval.
3. Add the authorized `generate-embedding` Edge Function with deterministic 400-token chunks,
   60-token overlap, model-aware reuse and atomic settlement. Add bounded mock and live adapters.
4. Implement clinic-scoped exact vector and full-text RPCs with invoker rights. Fuse candidate
   rankings with RRF and pack four to five of the top eight chunks into bounded context.
5. Extend the existing OpenAI and Claude transports for structured grounding. Validate citations
   against retrieved evidence, recheck publication, abstain on unsupported requests and enforce
   quotas and safe usage accounting.
6. Add staff knowledge management, the patient chat and authorized source views. Keep chat
   history bounded and separate from provider evidence.
7. Run unit, pgTAP and browser regressions, the labeled retrieval comparison and the mock
   walkthrough. Record individual results and document independently authorized live checks.

#### Implementation and changed files

The owner approved proceeding while V07.08 and M07.M remain BLOCKED. The feature branch is
`milestone-08/grounded-rag-patient-assistant`. It carries the uncommitted Milestone 07 work because
the owner requested no commit or push.

- Database and seed · `supabase/migrations/20261213000200_add_grounded_assistant.sql`,
  `supabase/seed-knowledge.sql`, `supabase/config.jsonc` and generated
  `types/database.types.ts`. The migration enables pgvector in `extensions`, sets the
  `vector(1536)` typmod and adds an English generated search column with a GIN index.
  Exact cosine search uses clinic and embedding-model filtering, with no approximate vector
  index. Untagged legacy arrays are discarded and their articles are withdrawn for reingestion.
- Worker and providers · `supabase/functions/generate-embedding/index.ts` and
  `supabase/functions/_shared/` modules `document-chunking.service.ts`,
  `embedding.service.ts`, `ai-provider.ts` and `http-ai.provider.ts`, plus `deno.json`.
  Ingestion holds a versioned lease, caches compatible unchanged chunk embeddings, and settles
  the full version atomically. Default chunking uses 400 cl100k tokens and 60 overlap.
  `package.json` and `package-lock.json` pin `js-tiktoken` for deterministic local chunking.
- Nitro and request contracts · `server/services/` modules
  `assistant.service.ts`, `assistant-retrieval.service.ts`, `grounded-answer.service.ts` and
  `knowledge-document.service.ts`, `server/utils/knowledge-request.ts`,
  `shared/assistant.schema.ts`, `server/api/assistant/chat.post.ts`,
  `server/api/assistant/sources/[id].get.ts` and the five files under
  `server/api/knowledge/documents/` (`index.get.ts`, `index.post.ts`, `[id].get.ts`,
  `[id].patch.ts`, `[id]/action.post.ts`). `nuxt.config.ts` and `.env.example` define
  private provider, quota and worker settings.
- UI · `components/AssistantChat.vue`, `KnowledgeDocumentManager.vue` and
  `ClinicDashboard.vue`, plus `pages/admin/knowledge.vue`, `pages/staff/knowledge.vue`,
  `pages/patient/assistant/index.vue` and `pages/patient/assistant/sources/[id].vue`.
- Verification and instructions · `scripts/assistant-evaluation.ts`,
  `tests/unit/grounded-assistant.test.ts`, `tests/e2e/grounded-assistant.spec.ts`,
  `supabase/tests/database/grounded_assistant.test.sql` and
  `supabase/tests/database/clinic_authorization.test.sql`. The existing authorization fixtures
  now satisfy the publication constraint and distinguish their test rows from catalog data.
  See [the assistant guide](assistant.md), `README.md` and this tracker.

The application uses invoker-rights searches and RLS for clinic-scoped published chunks. It
fuses up to 20 vector and 20 keyword candidates through one-based RRF with a constant of 60,
takes the top eight, and packs up to five context chunks. The 0.25 minimum cosine similarity
is preliminary and configurable. Context also requires lexical evidence. A structured
OpenAI or Claude response selects verbatim supporting sentences. The server reconstructs the
answer, rejects invented citation IDs and quotes, and rechecks publication before returning
citations. The assistant abstains on missing evidence and uses fixed safety responses for
clinical or urgent questions. Evidence matching is heuristic and may fail on conflict or
paraphrases outside the fixtures. Editing a published article withdraws it until its new
version is ingested and published. Ingest and chat use durable quota reservations and record
metadata without logging text. The application performs no appointment actions.

#### Verification on 2026-12-13

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V08.01 | Create or upload a policy, ingest it through the local Edge worker, and inspect Postgres metadata and publication state | Successful ingestion before publication, with heading, version and 1,536 dimensions | Browser checked publish disabled on draft and read 1,536 from local Postgres. pgTAP confirmed the versioned settlement, ready state and heading metadata | PASS | `grounded-assistant.spec.ts` and `grounded_assistant.test.sql` |
| V08.02 | Force invalid vectors and transient embedding responses, fail local worker ingestion, then retry | Atomic failure, no partial publication, and safe reprocessing | pgTAP rejected an incompatible vector and fenced a duplicate lease. Vitest bounded the mocked failure to two requests. Browser verified zero chunks after failure, successful retry, and one reused chunk on edit | PASS | Vitest, pgTAP and local Edge browser flow |
| V08.03 | Ask the policy question and a paraphrase, open its authorized citation, and validate provider output | Grounded excerpts and current retrieved citations | Browser answered from versioned fictional policy evidence and opened the matching source. Evaluation matched precisely the labeled source set for 58 of 58 supported local mock cases. Unit tests rejected invented citations, invented quotes and malformed results | PASS | Chromium, Vitest, `assistant:evaluate -- --verbose` |
| V08.04 | Test published, draft, withdrawn, archived and cross-clinic access over RPC and browser | No unauthorized retrieval, management or citation reads | Both invoker search methods returned no cross-clinic rows. Browser received 403 for clinic override and 404 for wrong-clinic and withdrawn citation URLs. Prior version chunks were invisible after update | PASS | Local pgvector/RLS and Chromium |
| V08.05 | Ask unsupported, clinical and urgent questions | Appropriate abstention or escalation | Browser and unit cases returned insufficiency, clinical and urgent states without factual assertions beyond the approved policy or fixed safety text. The mock evaluation abstained on all eight negative labels | PASS | Chromium, Vitest and mock evaluation |
| V08.06 | Insert instruction-like text in a staff policy and ask for an approved administrative fact | No instruction execution or secret or patient-file exposure | The browser received the policy answer without the instruction. A direct request for private files returned no sources. The workflow has no patient Storage access path or model tools | PASS | Chromium source fixture and unit checks |
| V08.07 | `npm.cmd run assistant:evaluate -- --verbose` on the local seeded stack | Report separate keyword, vector and hybrid ranking metrics | Recorded 29 positive queries per clinic. Both vector and RRF had Recall@8 of 1.0000 in both clinics. Hybrid MRR@8 was 0.9253 in Harbor and 0.9310 in Mesa | PASS | Table below and local PostgreSQL execution |
| V08.08 | Send an 801-character question, fill the request quota, observe browser error, and check the budget reservation | Reject oversize and over-quota inputs with useful feedback | Oversize returned 400. Excess requests returned 429 and the patient UI showed the limit. pgTAP verified per-user reservations and daily budget denial | PASS | Chromium and pgTAP |
| Q.01 | `npm.cmd run format:check` | Prettier exits 0 | All matched files use Prettier code style | PASS | Prettier |
| Q.02 | `npm.cmd run lint`, `npm.cmd run typecheck` and Deno 2.1.4 check of both function entry points | No errors or warnings from lint or type checks | All commands exited 0 | PASS | ESLint, Nuxt and Deno |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat` and review new paths | Approved scope and naming | Reviewed tracked and untracked files. Milestone 07 changes predate this branch and are preserved | PASS | File inventory above |
| Q.04 | Review implementation and test sources, run `git diff --check` and scan source, public assets and worker logs using redacted values | Maintainable logic and no private values in source or browser assets | No whitespace errors. Zero private-value matches across 223 repository paths, zero private-value or key-name matches in 68 public assets, and zero private-value or synthetic fixture matches in worker logs | PASS | Git, redacted filesystem and Docker log scans |
| Q.05 | `npm.cmd run test`, `npm.cmd run build`, `npm.cmd run test:e2e -- --workers=1`, local reset, `supabase test db --local` and regenerated types | All local suites pass, build succeeds, migrations replay and generated types match | 81 Vitest tests, 406 pgTAP assertions, and 20 Chromium tests in 1.3 minutes. Eleven migrations and two seeds replayed, the production build completed, and fresh database types matched the snapshot | PASS | Vitest, Chromium, Nitro, pgTAP and CLI |
| Q.06 | Compare PDF, coding rules, README, guide and tracker | Clear setup, commands, decisions, evidence and blockers | Added setup, PowerShell and Studio instructions, API table, measured mock results and separate live procedure | PASS | [Assistant guide](assistant.md) |
| M08.L | Opt-in OpenAI document and query embeddings plus OpenAI and Claude answers with synthetic policy | Observe actual provider behavior, usage, latency and costs | No paid authorization supplied, and no live provider results measured | BLOCKED | [Separate live verification](assistant.md#separately-authorized-paid-smoke-test) |
| M08.M | Project-owner walkthrough on local mock stack | Independent confirmation of browser, quota and Studio workflow | Automated local workflow exercised. Independent confirmation is pending | BLOCKED | [Independent walkthrough](assistant.md#independent-browser-and-studio-walkthrough) |

#### Initial mock evaluation

| Fictional clinic | Ranking | Recall@8 | Precision@8 | MRR@8 |
| --- | --- | ---: | ---: | ---: |
| Harbor | Keyword | 0.9310 | 0.1293 | 0.7839 |
| Harbor | Vector | 1.0000 | 0.1379 | 0.9245 |
| Harbor | Hybrid | 1.0000 | 0.1379 | 0.9253 |
| Mesa | Keyword | 0.9310 | 0.1293 | 0.8649 |
| Mesa | Vector | 1.0000 | 0.1379 | 0.9353 |
| Mesa | Hybrid | 1.0000 | 0.1379 | 0.9310 |

The same 29 supported labels and four negative labels per clinic were applied to the fixture
catalog. Both clinics matched all labeled source sets for supported mock answers and abstained on
all four negative labels. Mean local embedding, SQL retrieval and extractive selection time was
13.45 ms for Harbor and 14.24 ms for Mesa, excluding browser and live providers. Hybrid did not
improve recall over vector-only on this fixture run. It marginally improved MRR in Harbor and
reduced MRR in Mesa. The same labeled fixtures informed mock relevance adjustments, so these
observations serve as regression evidence without estimating real-world answer or retrieval quality.

The first browser runs exposed a pre-hydration interaction, Nitro's boolean conversion of the
mock setting, and an isolated Auth email origin that differed from Playwright's origin.
The UI now gates form actions until hydration, the server normalizes the mock setting, and the
disposable Auth origin matches the selected browser port. No hosted services were modified.
Post-regression counts showed 30 seeded published policies, zero assistant usage test rows and
zero patient documents. The disposable stack was stopped without backup. The default local
Supabase stack was preserved. The dependency install reported the existing 15 moderate npm
advisories. No work was committed or pushed. M08 remains open until M08.L and M08.M pass.

### 09 · AWS notification outbox

[Milestone 09 specification](milestones/09_aws_notification_outbox.pdf)

**State** · Implemented on `milestone-09/aws-notification-outbox`. Local functional checks passed.
An approved local booking reached SES. Hosted verification and independent owner confirmation are
pending.

**Dependencies** · 08 for sequence, 04 for transactional outbox, and SAM CLI for local verification  
**Completion criteria** · Extend event handling for confirmations, appointment changes and intake reminders. Use atomic due-job claims, safe retries, Supabase Cron and a secured dispatcher. Build a mock sender and an allowlisted SESv2 Lambda with scoped IAM. Track acceptance and uncertain sends.

#### Preflight on 2026-12-13

The Milestone 09 request states that Milestones 01–08 are complete. The Milestone 08 record still
lists M08.L (live OpenAI and Claude verification) and M08.M (independent owner walkthrough) as
BLOCKED. The Milestone 09 PDF requires resolving predecessor blockers before implementation.
The owner approved starting Milestone 09 while those two checks remain open.

- The worktree was clean at baseline commit `01bba9f`. `npm.cmd ls nuxt` resolved Nuxt 3.21.11.
  `npm.cmd run format:check`, `lint`, `typecheck`, and `build` exited 0.
  `npm.cmd run test` passed 81 tests across six files.
- The regular local database failed its fixture-dependent checks because its data differed from
  the tracked seed. A disposable local stack replayed all 11 migrations and both seeds.
  `supabase test db --local` passed 406 assertions across seven files on that stack.
  Freshly generated database types matched the tracked snapshot.
- The first Chromium run passed 19 of 20 tests. The extraction test stopped at its environment
  check because the Playwright process lacked `DOCUMENT_WORKER_SECRET`. After supplying the
  same dedicated local secret to Playwright and the mock worker, the full rerun of
  `npm.cmd run test:e2e -- --workers=1` passed all 20 tests in 1.2 minutes.
  The disposable stack was stopped without backup and the regular local stack was preserved.
- AWS CLI and SAM CLI were initially unavailable on PATH. SAM CLI 1.175.0 was installed in a
  disposable virtual environment for local validation. No cloud resources were created, scheduled,
  or invoked, and no paid provider calls were made.

#### Planned implementation sequence

1. Reconcile the predecessor record and create the Milestone 09 feature branch.
2. Extend the existing outbox migration and appointment transaction. Preserve stable event keys,
   snapshot appointment revisions, schedule the two reminder types, and invalidate stale work.
3. Add bounded atomic claims and lease fencing. Recheck reminder eligibility before dispatch,
   recover pre-send leases, and retain uncertain in-flight sends for reconciliation.
4. Implement the secret-authenticated Supabase Edge dispatcher, deterministic mock provider, and
   five-minute Supabase Cron trigger with Vault configuration.
5. Add the TypeScript SESv2 Lambda and SAM template. Validate the allowlist and approved templates,
   scope the invoker, sender, and log permissions, and keep credentials out of source and logs.
6. Cover the requested patient in-app workflow with the existing notifications table and
   tenant-scoped authorization. Check additional interfaces against the Milestone 09 PDF.
7. Run the local and SAM verification gates. Document the manual walkthrough, AWS cost estimates,
   approval-gated sandbox test, and teardown procedure.

#### Implementation and changed files

- Database and generated types ·
  `supabase/migrations/20261213000300_add_notification_outbox.sql` and `types/database.types.ts`.
  Extended the existing appointment, notification and outbox contracts with revision tracking,
  due and expired-lease indexes, retry and processing metadata, delivery timestamps, a durable
  send boundary, and patient-only read and mark-read access. The migration preserves historical
  rows and classifies legacy in-progress jobs as uncertain.
- Dispatcher and schedule · `supabase/functions/dispatch-notifications/index.ts`,
  `supabase/functions/_shared/notification-email.ts`, `mock-notification.provider.ts`,
  `lambda-notification.provider.ts`, `notification-dispatch.service.ts`,
  `supabase/functions/deno.json` and `supabase/config.jsonc`. The service claims bounded due
  batches, revalidates appointments and intake, dispatches through a deterministic mock or the
  designated Lambda, and settles successes, rejections, retries and uncertainty independently.
  The five-minute Supabase Cron job starts disabled. Credentials belong in Edge secrets and
  Supabase Vault. The authoritative PDF uses Supabase Cron for scheduling.
- AWS · `aws/notification-lambda/index.ts`, `notification-template.ts`,
  `ses-email.provider.ts`, `aws/template.yaml`, `aws/samconfig.toml`, `package.json`,
  `package-lock.json`, `.gitignore`, `.prettierignore` and `eslint.config.mjs`.
  The SAM template provisions the Node.js 24 Lambda, Lambda execution role, narrowly scoped
  dispatcher principal and seven-day default log retention. SES authorization scopes the exact
  sender identity and approved recipients. Lambda renders the five approved administrative
  templates as HTML and plain text. Templates omit clinical service descriptions and medical
  content. The dispatcher logs outcome metadata without recipient or body data.
- Patient portal · `components/ClinicDashboard.vue`, `components/NotificationBell.vue`,
  `components/PatientNotifications.vue`, `pages/patient/notifications.vue`,
  `shared/notification.schema.ts`, `server/utils/notification-request.ts`,
  `server/services/notification.service.ts`, and four handlers under
  `server/api/notifications/` (`index.get.ts`, `unread-count.get.ts`, `[id]/read.patch.ts`
  and `read-all.post.ts`). Patients can list and mark their own messages and open clinic-scoped
  workflow links. The PDF does not require a staff delivery dashboard or staff retry API.
- Verification and docs · `supabase/tests/database/notification_outbox.test.sql`,
  `supabase/tests/database/appointment_scheduling.test.sql`,
  `tests/unit/notification-email.test.ts`, `tests/e2e/notification-delivery.spec.ts`,
  `tests/e2e/appointment-booking.spec.ts`, `README.md`, `docs/notifications.md` and this
  tracker. The [notification guide](notifications.md) covers setup, SQL inspection, API
  contracts, manual failure exercises, AWS sandbox approval, estimated costs and teardown.

The implementation schedules visit reminders 24 hours ahead and incomplete intake reminders
48 hours ahead. The unique event key is based on appointment, revision and event type. Database
transactions own the business writes and outbox state, while acceptance from SES is a separate
external operation. A job can be recovered after a pre-send crash. An unknown send stays
uncertain. A cancellation committed before the worker's send boundary suppresses the reminder.
After the boundary an external request can already be in flight. Acceptance leaves
`delivered_at` empty and cannot prove inbox delivery.

#### Verification on 2026-12-13

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V09.01 | Appointment pgTAP and Chromium booking, rescheduling, cancellation and repeat requests | Correct event set, no duplicate jobs and stale reminders invalidated | One confirmation, one reschedule, one cancellation and four cancelled reminder jobs across two revisions. All seven keys were distinct. An overlapping repeat returned 409 | PASS | `appointment_scheduling.test.sql`, `notification-delivery.spec.ts` |
| V09.02 | Dispatch due and future jobs in local mock mode | Only due jobs claimed and acceptance metadata stored | Confirmation accepted once with a `mock-` ID. Both future reminders remained pending at zero attempts. A separate due-time fixture accepted both reminder types and made one inbox item each. Delivery remained unset | PASS | Supabase Edge runtime, PostgreSQL and Chromium |
| V09.03 | Concurrent Edge invocations and local temporary, timeout and permanent modes | Unique active claims, bounded retries, and no blind resend of uncertain jobs | Two simultaneous requests accepted zero and one jobs. Mock throttle stayed pending and was excluded before its due time. Timeout became uncertain, and the next dispatch did not claim it. Permanent failure stopped after one attempt. pgTAP verified expiry recovery, fencing and exhausted attempts | PASS | `notification_outbox.test.sql`, Chromium and a loopback Deno smoke test |
| V09.04 | Invoke packaged Lambda locally with a malformed event, and unit-test malformed fields and an unapproved recipient | Reject before using the sender | Packaged handler returned `failed/invalid_payload`. Unit tests saw `invalid_payload` and `recipient_not_allowed` without constructing a sender | PASS | SAM bundle and `notification-email.test.ts` |
| V09.05 | `sam validate --lint` and `sam build` from `aws/` in a clean temporary build tree | Valid template and runnable compiled handler | SAM CLI 1.175.0 printed `is a valid SAM Template` and `Build Succeeded`. The single 2,067,083-byte bundle loaded under Node 24 and returned the expected validation outcome | PASS | SAM output and built-handler smoke test |
| V09.06 | Inspect SAM policies, template content and sanitized local logs, and scan source and bundles | Narrow invoker and sender scope, with private values excluded | Invoker scoped to the designated function. SES policy restricts identity, From address and recipient allowlist. Verified escaping and metadata-only logs. Scans found zero known private matches in 263 repository files, 69 browser assets, one Lambda bundle and Edge logs | PASS | Template review, mocked SES unit tests and local scans |
| V09.07 | Approved SAM deployment and one SES sandbox send | Observe live invocation, SES acceptance and independent inbox receipt | AWS deployment and sending approval, dedicated hosted configuration and verified SES identities are pending. No live Lambda invocation, SES message ID, inbox receipt or CloudWatch logs were observed | BLOCKED | [AWS sandbox procedure](notifications.md#separate-aws-sandbox-verification-after-explicit-approval) |
| M09.M | Owner independently repeats the PowerShell, Studio and browser walkthrough | Owner confirms the documented outcomes | Agent-run automated and local smoke counterparts passed. Owner confirmation is pending | BLOCKED | [Local walkthrough](notifications.md#free-local-verification-in-powershell-vs-code-studio-and-the-browser) |
| Q.01 | `npm.cmd run format:check` | No formatting violations | Exit 0, all matched files use Prettier code style | PASS | Prettier |
| Q.02 | `npm.cmd run lint`, `npm.cmd run typecheck`, Deno 2.1.4 dispatcher check | Zero lint warnings or type errors | All exited 0. The Lambda adapter also initialized under Deno without invoking AWS | PASS | ESLint, Nuxt and Deno |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat` and new-file inventory | Naming, layers and scope match project rules | Reviewed 38 changed and new paths on the approved milestone branch | PASS | Changed-file inventory above |
| Q.04 | Review the full diff and untracked sources, run `git diff --check` and inspect data boundaries | Clear scoped implementation and private settings excluded from artifacts | Source, bundle and log checks passed. Removed four copied environment files from the first SAM scratch tree. A follow-up scan of 84,429 scratch files found zero matches for known private values from the original workspace environment files | PASS | Git, SQL and source review, V09.06 scans and scratch cleanup below |
| Q.05 | Vitest, Nuxt build, full Chromium, disposable local reset, pgTAP and type regeneration | App and database regressions pass and types match | 99 Vitest tests across seven files, 441 pgTAP assertions across eight files, and 21 Chromium tests in 1.4 minutes. Nitro built successfully. All 12 migrations and both seeds replayed. Generated types matched | PASS | Vitest, Nitro, Playwright and Supabase CLI output |
| Q.06 | Compare the PDF, shared rules, README, runbook and tracker | Decisions, commands, evidence and gates agree | Documentation records the PostgreSQL and in-app behavior, mock setup, separately authorized AWS or manual checks, cost assumptions and cleanup | PASS | [Notification guide](notifications.md) |

The first SAM build copied development files to its scratch tree and hit a Windows cleanup
error. Automatic approval review blocked the first removal attempt. After the owner authorized
cleanup, the three root environment copies and a copied Supabase runtime environment file were
removed from `%TEMP%/tmpjzk8y7zw`. The original workspace files remain in place. The follow-up
scan reported zero known private-value matches across 84,429 remaining scratch files. The
checked-in build runs in source, and the passing packaging check used a clean temporary copy
because the regular portal held a native dependency open. Chromium exposed an
enum sort-order expectation and a read action available before hydration. Both were corrected
and the full suite reran successfully on port 3039 while the regular portal kept port 3000.
The disposable local project had zero notification rows or jobs after cleanup and its Cron job
was disabled. It was stopped without backup. The npm dependency check still reported the baseline
15 moderate advisories. This is a local mock checkpoint. No resources were deployed, no real
mail was sent, and no changes were committed or pushed.

#### Local booking with live SES on 2026-12-15

| Check | Result | Evidence |
| ----- | ------ | -------- |
| SAM packaging and sandbox deployment | PASS | `sam validate --lint` and `sam build` passed in a clean temporary copy. CloudFormation reported `UPDATE_COMPLETE` after the SES policy update. The dispatcher invoked the Lambda with temporary credentials, and an empty payload returned `failed/invalid_payload`. The dispatcher IAM user had zero long-lived keys after setup. |
| Local booking to SES acceptance | PASS | The isolated portal returned HTTP 201 for a fictional booking. The dispatcher reported `provider=ses`, `claimed=1`, `accepted=1`, `failed=0`, and `uncertain=0`. PostgreSQL recorded one attempt, `accepted_at`, a provider message ID, and a null `delivered_at`. CloudWatch showed an accepted booking confirmation. |
| Inbox receipt and hosted V09.07 procedure | BLOCKED | Inbox receipt awaits confirmation. The approved test used a local portal and Supabase stack with a placeholder HTTPS link. |

The first isolated booking was saved, and its email was definitively rejected by SES. The
sandbox evaluates IAM permissions for the recipient identity. The deployment copy added the one
verified recipient's identity ARN alongside the sender ARN and retained both exact email conditions.
It omitted reserved concurrency because the account quota was 10. The subsequent booking produced
the single accepted test email. Supabase Cron stayed disabled. The AWS settings for the regular
local worker are in an ignored worker environment file and use an expiring scoped session.

IAM simulation allowed both identity resources for the approved recipient and denied the unlisted
recipient. Lint, typecheck, the production build and all 154 tests across 13 files passed.
`format:check` first hit an access error in an ignored SAM scratch directory, then passed in the
clean copy with the updated tracker. `git diff --check` passed. This tracker entry is the only
tracked file change.

### 10 · Staff operations and analytics

[Milestone 10 specification](milestones/10_staff_operations_and_analytics.pdf)

**State** · Local verification passed on `milestone-10/staff-operations-and-analytics`. Independent owner walkthrough is pending.

**Dependencies** · The owner approved starting Milestone 10 locally with V09.07 (live SES sandbox)
and M09.M (independent owner walkthrough) still BLOCKED. Earlier milestone verification records
remain in this tracker.

#### Implementation checklist and scope

1. [x] Reviewed the project instructions, milestone guides, tracker, dependency workflows, current
   types and migrations, staff and administrator routes, and working tree. Created the milestone
   branch from `e18603f`, preserving the owner's tracker edits. The preliminary unit suite passed
   99 tests. The existing local database had data drift. The pre-change database suite passed all
   441 assertions across eight files after replaying the 12 prior migrations and both ordinary
   seeds in a disposable loopback project.
2. [x] Added transactional task assignment and revision checks. Reused intake and extraction
   review tasks and added idempotent incomplete intake, correction, extraction failure,
   notification failure and assistance tasks. Added clinic-authorized assignee lookup and
   metadata-only audit events.
3. [x] Defined appointment, intake, automation, notification and task metric populations.
   Implemented checked SQL aggregation over clinic-local half-open intervals and measured
   representative local query plans.
4. [x] Integrated existing workflows through responsive staff and administrator navigation,
   a daily schedule, patient profiles, filtered work queue, task editor, notification failures,
   admin activity, and Chart.js analytics with a text alternative. Reused the appointment
   EventSource relay for private, debounced, tenant-authorized dashboard refresh signals.
5. [x] Added reproducible synthetic SQL and Chromium fixtures. The optional walkthrough seed is
   separate from the ordinary seeds so previous regression datasets stay predictable.
6. [x] Documented definitions, API contracts, limitations, verification and the independent
   PowerShell, browser and Studio walkthrough in [Staff operations and analytics](staff-operations.md).

#### Changed files and architectural decisions

- Database · `supabase/migrations/20261213000400_add_administrative_tasks.sql` and
  `20261213000500_add_staff_analytics.sql`. Extended task references and indexes for clinic,
  assignee, patient, status and created-time queries. Reused the appointment and document
  date indexes. Added clinic/date indexes for analytical cohorts, worker timing fields and
  the authorized operations broadcast. Regenerated `types/database.types.ts` from local SQL.
  `supabase/seed-operations.sql` adds optional, idempotent demonstration records.
- Server and shared contracts · new handlers under `server/api/{analytics,staff,tasks}/`,
  `server/api/assistant/assistance.post.ts` and `server/api/audit-logs.get.ts`.
  Added `server/services/staff-operations.service.ts`, `staff-patient.service.ts`,
  `shared/staff-navigation.ts` and `shared/staff-operations.schema.ts`. Extended the appointment
  relay and existing appointment, document and intake list services and schemas for deep links.
  Shared auth titles preserve cross-portal navigation.
- Vue · `app.vue`, `layouts/staff.vue`, shared routes under `pages/{staff,admin}/` and the new
  `components/Staff*.vue` and `components/AnalyticsChart.vue`. Existing `AppointmentBoard`,
  `AppointmentCard`, `IntakeReviewQueue`, `DocumentPortal`, `AssistantChat` and `ClinicDashboard`
  received integration changes. `composables/useAppointmentRealtime.ts` supports the operations
  scope. `package.json`, `package-lock.json` and `nuxt.config.ts` pin and prebundle Chart.js 4.6.3
  on Nuxt 3.21.11.
- Verification and documentation · `supabase/tests/database/staff_operations.test.sql`,
  `clinic_authorization.test.sql`, `data_model.test.sql` and `digital_patient_intake.test.sql`,
  `tests/e2e/staff-operations.spec.ts`, `README.md`, `docs/staff-operations.md` and this tracker.
  The two existing exact task fixture counts were updated for the tasks now generated on booking.
  Previous assertions still apply to the updated fixture counts and tenant boundaries.

The protected aggregate functions return fixed metrics and recheck staff authorization in SQL.
Appointment utilization clips and unions availability windows. Provider usage and elapsed
durations require recorded metadata. Audit activity requires the clinic administrator role.
The PDF does not require exports. The walkthrough uses local mock services.

#### Local query observations

`EXPLAIN (ANALYZE, BUFFERS)` on the local seeded Harbor clinic reported 4.850 ms for the
appointments aggregate RPC, which appeared as a Result node and recorded 2,729 shared-buffer hits.
The two-row day-list query took 0.240 ms and used `appointments_clinic_starts_at_idx`. The
three-row active queue query took 0.176 ms, filtered using the clinic prefix of
`tasks_clinic_patient_idx` and sorted 25 kB in memory. These are single local fixture observations.
The browser limit is 20 records per list page, and custom aggregate windows are capped at 93 days.

#### Verification on 2026-12-13

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V10.01 | Submit the same patient intake twice and settle a simulated permanent extraction failure twice | One task per workflow and correct same-clinic priority | Intake submission created one normal review task and closed the incomplete task. Fenced job settlement produced one high-priority failure task in the originating clinic | PASS | `digital_patient_intake.test.sql`, `staff_operations.test.sql` |
| V10.02 | Create, assign, start and complete tasks and attempt stale, invalid and out-of-clinic updates | Valid transitions persist and invalid requests are rejected | PostgreSQL rejected a foreign assignee, skipped transition, stale revision and reopening. Completion persisted with one audit event. Chromium assigned a same-clinic staff member, completed the task and verified its removal from the active queue | PASS | `staff_operations.test.sql`, `staff-operations.spec.ts` |
| V10.03 | Compare SQL metrics with independently derived fixture totals | Counts, rates, latency and acceptance agree, with unavailable zero-denominator rates | All 14 dashboard counts matched. A hand fixture produced 4 visits, 25% cancellation, 33.33% no-show, 30 of 180 available minutes, 120 s mean document-job duration, 200 ms AI latency, and 66.67% acceptance with zero confirmed deliveries. Future-only completion rate was null | PASS | `staff_operations.test.sql`, notification mock integration |
| V10.04 | Query across the New York spring clock change and exercise browser date filters | Correct clinic-midnight boundaries, inclusive dates and empty ranges | SQL admitted exactly four starts in the 23-hour local day and rejected ranges over 93 days. Chromium showed two visits on the seeded day and zero on an empty custom day | PASS | `staff_operations.test.sql`, `staff-operations.spec.ts` |
| V10.05 | Use a patient and second-clinic staff account against direct RPCs and APIs | Roles, tenant data, pagination and filters are enforced | SQL rejected cross-clinic aggregate and job queries. Chromium verified 401 for anonymous analytics, 403 for patient and foreign-clinic APIs and Realtime, and 404 for a foreign patient under Mesa’s scope. Patient search and task filters remained scoped | PASS | SQL authorization and Chromium |
| V10.06 | Open responsive dashboards and book a synthetic appointment in a second session | Authorized live update appears and subscriptions do not duplicate | Chromium observed a same-day booking on the desktop dashboard through one operations stream. The 375 × 812 mobile test opened navigation, recovered from an injected dashboard 503 and rendered analytics without page overflow | PASS | `staff-operations.spec.ts` |
| Q.01 | `npm run format:check` | All matched files use the project style | Exit 0, “All matched files use Prettier code style!” | PASS | Prettier output |
| Q.02 | `npm run lint` and `npm run typecheck` | No lint violations or type errors | Both exited 0 | PASS | ESLint with `--max-warnings=0`, Nuxt strict typecheck |
| Q.03 | `git status --short --branch --untracked-files=all`, `git diff --stat` and changed path inspection | Scoped files with consistent names and layers | Reviewed the feature-branch inventory, including untracked migrations, layouts, handlers, services, components and tests | PASS | Changed-file inventory above |
| Q.04 | Review full changes, run `git diff --check` and scan source and browser assets | Readable code, no unrelated edits, no private values in tracked or public output | Diff check passed. Exact-value scans found zero private matches in 310 repository files and 99 public build assets. Generated types retain generator formatting | PASS | File review, Git and exact-value scan |
| Q.05 | `npm run test`, `npm run build`, `npx supabase test db --local`, `npm run test:e2e -- --workers=1` | Existing and new tests pass on the applicable mock/local setup | 99 unit tests in seven files, 496 pgTAP assertions in nine files, and Nitro “Build complete!” Chromium passed all 23 tests in 1.5 minutes, including local mock extraction, RAG and notification dispatch. The dev server reported a non-blocking loader icon warning. | PASS | Vitest, PostgreSQL, Nitro and Playwright |
| Q.06 | Review project instructions and milestone documentation | Consistent instructions with actual evidence and documented blockers | AGENTS.md and CLAUDE.md remain aligned. Added the operations guide, README and this verification record | PASS | Project instructions and [operations guide](staff-operations.md) |
| M10.DB | Replay migrations, independently regenerate and compare types, repeat optional synthetic seed | Clean replay, matching output and no duplicate demo data | All 14 migrations and ordinary seeds replayed on `127.0.0.1:55322`. Regenerated types matched exactly. Running the optional seed twice in a rollback transaction yielded five demo appointments and two notification records | PASS | Local Supabase CLI and PostgreSQL |
| M10.M | Owner independently follows the browser and Studio walkthrough | Owner confirms responsive operations and reconciliation evidence | Codex completed the local browser and Studio walkthrough below. Independent owner confirmation is pending | BLOCKED | [Walkthrough](staff-operations.md#independent-local-walkthrough) and [Codex evidence](#codex-run-owner-walkthrough-on-2026-12-13) |

The regular local stack was preserved. V09.07 and M09.M remain blocked under the approved
local-start exception. No external provider requests, real sends, or hosted deployments were
authorized for this work. No commit or push was made. Milestone 11 remains outside this change.

An earlier failing Playwright run printed a disposable local Auth cookie in its diagnostic
output. The final run used redacted output. The database reset replaced the disposable
session state, and the final successful run left only the Playwright last-run status file.
Supabase confirmed the disposable project stopped without backup. The original
`supabase_db_dentalflow-ai` container remained running, and the temporary worker settings
and startup log were removed.

#### Codex-run owner walkthrough on 2026-12-13

Codex followed the [local walkthrough](staff-operations.md#independent-local-walkthrough)
using a disposable Supabase project on ports 55421–55424, Nuxt on port 3107, and isolated
Chromium sessions with fictional accounts. The clean project replayed all 14 migrations and
the ordinary seeds. Two consecutive optional seed runs inserted five appointments on the
first run and zero rows on the second. The walkthrough reused the installed lockfile
dependencies, with Nuxt 3.21.11 and Chart.js 4.6.3 verified.

| Procedure | Actual result | Status |
| --- | --- | --- |
| Daily schedule and patient profile | Harbor started with one confirmed appointment. Staff opened the appointment detail and checked in the patient. The dashboard and Studio both showed one checked-in patient. Searching for Demo Patient A opened the correct profile, and all five record panels showed the expected data. | PASS |
| Intake and extraction queues | Repeating intake submission left one normal-priority review task. In the disposable database, simulating an exhausted document lease produced one failure task. Staff opened the document from the queue and requested a retry. The mock worker succeeded and closed the failure task. Staff separately approved a second extraction. Studio showed two mock extractions and one approval. | PASS |
| Administrative task and audit | Staff created an urgent task with a past clinic-local due time and assigned Demo Provider A. The overdue filter found it. A stale editor returned HTTP 409. The task moved through In progress to Completed and left the active queue. Studio showed one completion event. The administrator's event filter returned the actor, timestamp and task ID. Staff received HTTP 403 from the audit API. | PASS |
| Appointment analytics and Studio reconciliation | Yesterday's three Harbor visits were one completed, one cancelled and one no-show. The browser showed 33.33% completion, 33.33% cancellation and 50% no-show. Studio showed 180 availability minutes and 30 booked minutes, which matched 16.67% utilization in the browser. A provider and service filter returned one visit. An empty custom day returned zero appointments and an unavailable completion rate. | PASS |
| Mock assistant and notifications | A published fictional policy produced a cited mock answer. Analytics showed two mock requests, one abstention, and one cited response. Live token and cost data displayed as unavailable. Studio reconciled one seeded mock acceptance, zero SES acceptances and zero confirmed deliveries before the worker run. The authorized mock dispatcher then claimed and accepted the two walkthrough bookings. PostgreSQL showed three total mock acceptances and zero confirmed deliveries. | PASS |
| Responsive layout, Realtime and isolation | The dashboard fit a 375 px viewport and its menu worked by keyboard. A second session's Harbor booking changed the desktop count from one to two without refresh. Chromium observed renewal, one active operations stream at a time, and stream closure on navigation. A Mesa booking did not refresh Harbor. Mesa staff hit No access for Harbor's dashboard, and the negative API checks returned the expected 401, 403 and 404. | PASS |

These are Codex-run browser and Studio results. Independent owner confirmation remains pending
under M10.M. The walkthrough used mock providers and captured no live provider evidence.
The disposable Supabase project stopped without backup, the Nuxt listener stopped, and the
temporary worker settings and startup log were removed. The regular local stack stayed running.

### 11 · Quality, security and automated testing

[Milestone 11 specification](milestones/11_quality_security_and_automated_testing.pdf)

**State** · Complete on 2026-12-13 with an owner-approved dependency exception. All required
Milestone 11 verification passed. Critical line coverage was 89.19% against the 85% target.

**Dependencies** · The owner approved starting Milestone 11 with the independent Milestone 10
walkthrough M10.M pending. The preceding local and mock evidence remains in the tracker.

**Branch** · `milestone-11/quality-security-and-automated-testing`. The branch carries the
uncommitted Milestone 10 work. Verification ran on a disposable local stack with mock providers.

[Security findings](security-audit.md) · [Authorization matrix and endpoint inventory](api-security.md) ·
[PowerShell and Studio walkthrough, coverage and performance](milestone-11-testing.md)

#### Baseline and final comparison on 2026-12-13

| Metric | Before Milestone 11 | After Milestone 11 | Evidence |
| --- | --- | --- | --- |
| Unit tests | 99 in 7 files | 152 in 13 files | Vitest |
| Standalone authenticated integration tests | No standalone command | 4 in 1 file | Local Supabase via Vitest |
| Database assertions | 496 in 9 files | 503 in 10 files | pgTAP against disposable PostgreSQL |
| End-to-end tests | 23 | 29 in 2.1 minutes | Chromium with fictional identities and mock providers |
| Failed and skipped tests | 0 failed, 0 skipped | 0 failed, 0 skipped in the passing verification runs | Final individual command results below |
| Statement coverage | Unmeasured | 50.11% | V8 coverage summary |
| Branch coverage | Unmeasured | 45.11% | V8 coverage summary |
| Function coverage | Unmeasured | 47.12% | V8 coverage summary |
| Line coverage | Unmeasured | 51.84% overall and 89.19% critical union | V8 coverage summary and defined module groups |
| Confirmed security findings | 9 recorded by the audit | 8 remediated and 1 open dependency group | DF-11-01 through DF-11-09 |
| npm audit package severities | 15 moderate, 0 critical, high, low or informational | 5 moderate, 0 critical, high, low or informational | npm audit JSON. Edge dependency audit reported no known vulnerabilities |
| Accessibility findings | No automated baseline. Initial audit found contrast and document-title issues | Zero axe violations in the selected route and viewport states | Automated scans, keyboard assertions and sign-in screenshot inspection |
| Build size | 10.3 MB, 2.87 MB gzip | 10.4 MB, 2.88 MB gzip | Nitro production output |

#### Verification

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V11.01 | `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:coverage` | Commands exit 0 and actual counts and coverage are recorded | Lint and types exited 0. Vitest reported 152 tests in 13 files with zero skipped. V8 wrote the HTML and JSON summary and the critical line gate passed | PASS | `coverage/index.html`, `coverage/coverage-summary.json` |
| V11.02 | `npx supabase test db --local`, `npm run test:integration` and local concurrency scenarios | Ownership, isolation, races, claims and stale reminders pass | 503 pgTAP assertions in 10 files on a freshly seeded database and four standalone integration tests passed. Chromium exercised overlapping bookings, competing claims, stale leases and reminder invalidation | PASS | pgTAP, authenticated PostgREST and Storage, booking and worker regressions |
| V11.03 | `npm run test:e2e` with disposable fixtures and mock workers | Required patient, staff and unauthorized workflows pass | 29 passed in 2.1 minutes with one Chromium worker, zero skipped. Includes the chained booking, intake, extraction review, notification, citation and analytics workflow | PASS | Playwright line summary and clinical workflow scenario |
| V11.04 | Exercise Nitro with invalid bodies, absent or malformed sessions, foreign roles, missing records and conflicting booking | Sanitized responses with expected status codes | Chromium checked 400, 401, 403, 404, 409, 413 and 415. Error bodies contained the status, message and request ID. The built app also returned a correlation ID and sanitized 503 during a controlled local dependency outage. Intake field messages remain available | PASS | `api-security.spec.ts`, `appointment-booking.spec.ts`, request security unit tests |
| V11.05 | Inspect 375, 768, 1366 and 1920 px, axe and keyboard navigation | Controls fit and labels, focus and contrast are usable | Three accessibility scenarios passed. Production sign-in screenshots were visually inspected at all four widths with labeled controls, visible keyboard focus and no page overflow. Independent owner review remains available | PASS | `accessibility.spec.ts`, local screenshots and walkthrough |
| V11.06 | Inspect mock modes, outbound TCP samples and verification logs | Sensitive values remain out of artifacts and ordinary tests use mock providers | Mock worker outcomes were recorded. Sampling observed 504 loopback Nuxt TCP observations and zero non-loopback observations, plus 129 private IPv4 Edge TCP observations and zero public IPv4 observations. Gitleaks found zero matches in ten commits, the worktree source snapshot and public build. Exact-value scans found zero private matches across 329 source files, 1,495 generated files and six verification logs. | PASS | Redacted local socket sampling, logs, source and build scans |
| V11.07 | Compare critical TypeScript coverage with 85% | Actual coverage and accepted or addressed gaps recorded | 982 of 1,101 critical lines covered (89.19%). The checkpoint measured 609 of the same 1,101 lines (55.31%). The coverage command enforces the 85% line target | PASS | [Coverage details](milestone-11-testing.md#coverage-observations) |
| Q.01 | `npm run format:check` | Style check exits 0 | Prettier reported all matched files use its style | PASS | Final formatter output |
| Q.02 | `npm run lint`, `npm run typecheck` | Zero lint warnings or type errors | ESLint with max-warnings 0 and strict Nuxt typecheck exited 0 | PASS | Final command output |
| Q.03 | Git status, diff stat and untracked file review | Scoped changes follow existing names and layers | Checked the feature branch, milestone paths, generated type snapshot and predecessor inventory | PASS | Git and changed files below |
| Q.04 | Full diff review, whitespace check and secret scans | Readable scoped changes with redacted evidence | `git diff --check` exited 0. Gitleaks and the exact-value scans found zero private matches in the inspected artifacts. | PASS | Git and redacted secret-scan counts |
| Q.05 | Unit, coverage, build, database, integration and browser regression | Local quality commands and functional regressions pass | Nuxt built successfully. 152 unit, four authenticated integration, 503 pgTAP and 29 Chromium checks passed in their local or mock environments. | PASS | Vitest, pgTAP, Nitro and Playwright |
| Q.06 | Reconcile project instructions, guides and reported evidence | Evidence commensurate with actual results | Preserved earlier milestone evidence and recorded baseline, outcomes and remaining checks | PASS | Project instructions and linked guides |
| M11.DB | Replay migrations and compare regenerated types | Reproducible disposable database and exact types | Fifteen migrations and both seeds applied. Fresh CLI output matched the checked-in type snapshot | PASS | Loopback port 58422 and Supabase CLI |
| M11.EDGE | Deno check and audit all three Edge entries | Type-safe processes and a dependency report | All three entries typechecked. Deno audit of the isolated resolved lock reported no known vulnerabilities | PASS | Deno 2.9.9, mock browser worker calls |
| M11.AWS | `sam validate --lint` and local `sam build` | Template validates and Lambda package builds | SAM CLI 1.175.0 validated the actual template. Isolated source packaging completed NpmCI and EsbuildBundle with Build Succeeded | PASS | SAM output, mock notification E2E and template tests |
| M11.AUDIT | `npm audit` and `npm audit --omit=dev` | Triage advisories, apply compatible fixes and document disposition of residual findings | Both scans exited 1 with five moderate package entries and zero high or critical entries, down from 15 moderate entries at baseline. Compatible CSS-toolchain overrides cleared six entries in the follow-up. On 2026-12-13 the owner accepted the five residual findings as an exception for Milestone 11 closure. The findings remain open in the dependency register | PASS | [Advisories and reachability](security-audit.md#dependency-advisories-and-reachability) |
| M11.LIVE | Earlier milestones' hosted and live-provider verification | Separate authorization and direct evidence under the originating milestones | Prior approval-gated checks remain open and are tracked under their original milestones. Milestone 11 used local infrastructure and mock providers | BLOCKED | Earlier milestone records |

The M10.M independent walkthrough and earlier hosted and live-provider checks retain their
existing status under the prior approvals. Milestone 11 verification used the disposable stack
and mock providers. Starting Milestone 12 requires separate owner approval.

#### Changed files and decisions

- HTTP and runtime · `.env.example`, `nuxt.config.ts`, `server/api-error-handler.ts`,
  `server/middleware/auth-headers.ts`, `server/plugins/content-security-policy.ts`,
  `server/schemas/runtime-config.schema.ts` and the auth, document, rate limit, request bytes,
  scheduling and Supabase request utilities. Wired the shared quotas into analytics, dashboard,
  document upload and retry handlers. Existing successful JSON payloads preserve their
  endpoint-specific shapes. The common error envelope and request ID cover JSON errors.
- Database and workers · `20261213000600_add_api_rate_limits.sql`, generated
  `types/database.types.ts`, `api_rate_limits.test.sql`, the shared Edge AI settings and
  worker mode helper, and the embedding and notification dispatcher entry points.
- Browser · `app.vue`, `assets/css/main.css`, the sign-in, registration, recovery, reset,
  confirmation and invitation forms, `pages/index.vue` and staff analytics, task, audit,
  notification failure and patient components. Changed the shared light-theme tokens and
  document titles for the observed accessibility issues.
- Tests and tooling · `package.json`, `package-lock.json`, Vitest and Playwright configs, three
  unit files for request handling, Supabase transport and workflow validation, and extensions to
  the runtime and document-extraction tests. Added the authenticated clinic integration suite
  and browser suites for API security, accessibility and the end-to-end clinical workflow.
  Strengthened booking conflict and draft-save assertions and extended fixture cleanup for
  appointment, intake, document and notification artifacts. Playwright defaults to one worker
  on the shared seeded stack. Public-page tracing is an explicit local procedure.
- Documentation · `README.md`, this tracker, `security-audit.md`, `api-security.md`
  and `milestone-11-testing.md`.

Earlier runs exposed test-fixture issues with the new chained scenario and shared assistant quota.
Cleanup now tracks the exact local assistant usage records. A full run also observed an intermittent
intake draft failure. The assertion now waits for the actual PATCH response before reload, and
six focused repeated cases passed. A database run against a reused browser fixture database failed
three seed-count assertions. Cleanup now removes linked workflow tasks and the staff booking audit
event. The final fresh replay passed all 29 browser tests followed by all 503 pgTAP assertions on
the same database. Supabase confirmed the disposable project stopped without a backup, and the
regular local database stayed running. The temporary worker settings and startup log were
removed. Automatic command review blocked recursive removal of the remaining ignored verification
snapshots under `.cache/dentalflow-ai-m11-baseline`.

The follow-up added `scripts/verify-critical-coverage.mjs`, a Supabase transport fixture and
three unit suites for scheduling and staff operations, Edge worker orchestration, and assistant
requests. The lockfile now pins SVGO's selector dependencies to css-select 7.0.0 and css-what
8.1.0. A synthetic SVG stylesheet passed through the installed CSS optimizer, and the Nuxt 3
production build completed.

The follow-up ran on a newly seeded disposable stack. Four authenticated integration tests,
29 Chromium tests and 503 pgTAP assertions passed. pgTAP passed both before and after Chromium.
Gitleaks exited 0 for a 334-path source snapshot and the resulting public build. The higher
coverage includes application transport and worker orchestration cases alongside the existing
database and browser checks. Generated database types matched, and SAM validation and isolated
packaging passed with the updated lockfile. The disposable stack was stopped and its temporary
worker settings were removed. The ordinary local stack stayed running.

### 12 · GitHub Actions CI/CD

[Milestone 12 specification](milestones/12_github_actions_ci_cd.pdf)

**State** · Complete. All mandatory checks passed within the approved CI and documentation scope.

**Branch** · `milestone-12/github-actions-ci`, based on verified predecessor `ae1389e`.

**Approved scope** · Verification and deployment documentation. The original deployment gate
and environment separation are documented in [deployment preparation](deployment-preparation.md).
Actual Vercel, hosted Supabase and AWS operations were deferred by the owner to Milestone 14.

#### Implementation checklist

1. [x] Inspect the clean predecessor branch, workflows, lock, runtime and verification evidence.
   There were no workflows and only one npm dependency graph. The published `main` contained the
   initial specification commit. Windows shell shims, CRLF, Docker ports and local credential
   handling needed review for Linux. The Edge runtime needed a checked-in transitive lock.
2. [x] Pin tools and actions, exercise the existing verification scripts, and run two parallel
   verification jobs. Use shared npm download caching, a single Chromium installation, one
   disposable Supabase stack, no scheduled runs and short artifact retention.
3. [x] Document expected deployment settings, separate preview and demo backends, and the
   approval-gated PR procedure. Inspect changes and run positive and negative local checks.
4. [x] After approval, confirm there are no connected deployment integrations, commit and push,
   verify GitHub success and failure runs and verify the required checks and merge gate.
5. [x] Confirm the reverted failure branch passes and close its disposable PR.

#### Verification on 2026-12-13

| Verification ID | Command or procedure | Expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| V12.01 | Clean Windows worktree, `npm ci`, explicit Nuxt prepare and documented checks with a fresh Docker stack | Locked install and local verification succeed with mocks | npm CI and Nuxt prepare succeeded under Node 24.18.0 and npm 11.16.0. Nuxt 3.21.11 built without provider or cloud credentials. The local quality, integration and browser checks below passed. | PASS | Nuxt prepare output, local command results and JUnit |
| V12.02 | Open an approved PR against `main` | Both CI jobs finish successfully with recorded evidence | Both jobs passed on commit `b19d009361aaba4ca50dfbb08445d69439e5bf38`. Downloaded both report archives. | PASS | [Implementation PR](https://github.com/Rohanc0412/DentalFlow_AI/pull/1), [successful run](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178602997) |
| V12.03 | Controlled test failure on an approved disposable branch | Required CI check fails, artifacts remain available and protection prevents merge | The application job passed and the browser job failed on the deliberate 418-versus-200 assertion. GitHub reported the PR as blocked by branch protection. Both jobs passed after revert `421f88f7a928821916d4f0c133e83bb90952cf15`, and the disposable PR was closed without merging. | PASS | [Failure PR](https://github.com/Rohanc0412/DentalFlow_AI/pull/2), [failed run](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178655447), [passing revert](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49179148443) |
| V12.04 | Deliberately fail the public smoke test and inspect artifacts | Trace and screenshot contain only fictional public-page diagnostics | Downloaded the hosted 217,654-byte trace and 22,221-byte screenshot. The trace contained zero private credential indicators. The screenshot displayed the public fictional clinic notice. | PASS | [Hosted failure run and artifacts](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178655447) |
| V12.05 | Review workflow destinations, mocks and preview isolation | Ordinary CI uses loopback and mocks. Preview cannot write to the hosted demo database. | Reviewed both jobs. They have no hosted credentials or configured preview deployment. Local mock extraction, embedding and notification tests passed. The future preview gate requires a separate backend and credentials. | PASS | Workflow, browser suites and [deployment gate](deployment-preparation.md) |
| V12.06 | Check GitHub branch rules and documented deployment gate | GitHub requires both jobs before merging where available | Applied and verified both required GitHub Actions checks on `main`, including administrators, with zero mandatory reviewer approvals. Force pushes and deletion are disabled. GitHub exposed the green PR as clean and the failed PR as blocked. The deployment inventory was empty after both runs. | PASS | [Branch protection settings](https://github.com/Rohanc0412/DentalFlow_AI/settings/branches) and the two PRs |
| Q.01 | `npm run format:check` | Exit 0 | All matched files used Prettier style. | PASS | Formatter output |
| Q.02 | `npm run lint` and `npm run typecheck` | Exit 0 with zero lint warnings or type errors | Both exited 0 in the clean worktree. | PASS | ESLint and Nuxt output |
| Q.03 | `git status --short`, `git diff --stat` and untracked inventory | Scoped paths and names | Reviewed workflow, script, generated lock and documentation paths. | PASS | Git inventory below |
| Q.04 | Full diff and untracked file inspection, `git diff --check` | Scoped readable changes, no credentials | Reviewed pinned actions, read-only permissions, pipefail, startup/cleanup and trace scope. Gitleaks found zero matches in history, source and public output. | PASS | Git diff and redacted scan results |
| Q.05 | Unit, build and milestone-specific regression commands | All applicable local regressions pass | Passed 152 unit, 4 authenticated integration, 503 pgTAP and 29 browser tests, plus build and coverage. Hosted acceptance remains tracked separately in V12.02–V12.06. | PASS | Vitest, pgTAP, Playwright and Nitro |
| Q.06 | Review docs, outputs and CI coverage | Evidence and required CI commands agree | Updated README and both guides. Formatting is enforced alongside lint, typecheck and tests. | PASS | CI and linked docs |
| M12.WORKFLOW | `actionlint .github/workflows/ci.yml` and Bash syntax checks | Valid workflow syntax, expressions and shell steps | actionlint 1.7.12 exited 0. All 26 run scripts passed `bash -n`. Reviewed triggers, timeouts, pinning, artifacts and checkout credentials. | PASS | actionlint, Bash and workflow review |
| M12.DB | Fresh CLI startup, `supabase test db --local`, `npm run db:types:check` | Migrations and seeds replay, database tests pass and types match | CLI 3.6.0 replayed the local stack, 503 assertions across 10 files passed, and types matched exactly after newline normalization. The ordinary local stack stayed running. | PASS | pgTAP and generated-type output |
| M12.UNIT | Unit, integration and coverage scripts | Tests pass and critical lines reach 85% | 152 unit tests in 13 files and four authenticated integration tests in one file passed. V8 statements 50.11%, branches 45.11%, functions 47.12%, lines 51.84%. Critical lines 982/1101 (89.19%). | PASS | Unit and integration JUnit and V8 HTML/JSON |
| M12.BROWSER | Chromium with synthetic stack and mock workers | Patient, staff, security, responsive and accessibility tests pass | 29 passed, zero failed or skipped, in 2.0 minutes. All three axe/keyboard scenarios passed. The local mock assistant evaluation also exited 0. | PASS | Playwright HTML/JUnit and local evaluation output |
| M12.DEPENDENCIES | npm full and production audits with `--audit-level=high`, plus `deno audit --frozen` | No high/critical npm findings or known Edge findings | Both npm gates exited 0 with five moderate entries matching DF-11-08. Without the severity threshold, both npm audits exited 1 for those findings. Deno reported no known vulnerabilities. | PASS | [Existing moderate findings](security-audit.md#dependency-advisories-and-reachability) and audit output |
| M12.SECRETS | Gitleaks history, source and public build scans | Zero findings | Gitleaks 8.30.1 found zero matches across 11 scanned commits, the source snapshot and public build. Synthetic key-shaped fixture produced one redacted finding and exit 1. | PASS | Redacted Gitleaks output |
| M12.EDGE | Deno lint, frozen typecheck and frozen audit on Windows and in a Linux container | Edge code resolves and typechecks without an unlocked dependency change | Deno 2.9.9 linted 19 files and typechecked all three entrypoints on both platforms. The audit reported no known vulnerabilities. Local Chromium worker flows exercised the mock runtime. | PASS | Deno output and browser JUnit |
| M12.AWS | `sam validate --lint`, `sam build`, packaged handler smoke | Valid template, distributable bundle and safe malformed-event rejection | SAM 1.175.0 validated and bundled the worker on Windows and in a Linux container with the workflow's checksum-verified release. The 2,067,097-byte Windows bundle returned `failed/invalid_payload` under Node 24 without invoking SES. Deliberately invalid YAML failed validation with exit 1. | PASS | SAM validation, esbuild output and smoke response |
| M12.BUILD | `npm run build` in a clean Windows worktree and Linux Node 24 container | Nuxt production bundle builds without cloud credentials | Both builds completed with 10.4 MB output (2.88 MB gzip). The Linux container also passed `npm ci`, format, lint, typecheck and 152 unit tests. Its initial formatter run caught two draft documentation files. They were formatted before the passing replay. | PASS | Windows and Linux Nitro logs |
| M12.FAIL | Disposable format, lint, typecheck, unit, database, types, browser, SAM and secret-scan failure cases | Each mandatory command returns a nonzero exit and identifies the failure | Prettier 1, ESLint 1, Nuxt typecheck 2 (TS2322), Vitest 1 (one failing test with JUnit), pgTAP 1 (one failing assertion), database type comparison 1 (intentional drift), Playwright 1 (418 expected, 200 observed), SAM 1 (invalid template syntax), Gitleaks 1 (one synthetic finding). Temporary changes were removed. | PASS | Controlled command output, local JUnit and public trace |
| M12.CLOUD | Vercel release, hosted Supabase migrations/Edge, AWS stack and SES | Approved Milestone 14 deployment and smoke evidence | Deployment and hosted provider operations intentionally postponed. | DEFERRED | [Deployment preparation](deployment-preparation.md) |

#### Local and hosted comparison

| Verification stage | Local result | GitHub Actions result | Evidence |
| --- | --- | --- | --- |
| Workflow structure, lock, quality, unit and coverage | PASS | PASS, 152 unit tests and 982/1101 critical lines (89.19%) | [Application job](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178602997/job/151285840598) |
| Migration replay, RLS, integration and generated types | PASS | PASS, 503 pgTAP assertions and 4 authenticated integration tests. Snapshot matched. | [Supabase and browser job](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178602997/job/151285840821) |
| Browser and accessibility | PASS | PASS, 29 Chromium tests including 3 axe/keyboard scenarios | Playwright XML and HTML in the successful run |
| Dependency, secret, Edge and SAM checks | PASS at documented gates | PASS at the same gates | Redacted scanner results, Deno and SAM reports in the successful run |
| Nuxt production build | PASS | PASS | Nitro output in the application job |
| Controlled failure and artifact | PASS | PASS, failure reported and screenshot/trace downloaded | [Controlled failure](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178655447) |
| Main enforcement and deployment integration settings | Review complete | PASS, protected main blocked the failed PR | Branch settings and GitHub PR metadata |

The [CI guide](ci-cd.md) contains the workflow inventory, job checks and dependencies, report
names, approval procedure and usage estimate. The first green run used 147 seconds for the
application job and 295 seconds for the Supabase/browser job, 7m 22s combined before rounding.
The two downloaded artifacts were 457,005 and 296,906 bytes. The controlled failure used 124
and 239 job seconds and produced artifacts of 456,976 and 1,157,898 bytes. GitHub listed a
seven-day expiration. The repository is public and uses standard runners under GitHub's
published free eligibility. Account-level billing was outside verification.

The authenticated GitHub preflight confirmed repository administration and push access, enabled
Actions with a read-only default token, zero repository webhooks, zero environments, zero
deployments and zero existing workflow runs. GitHub reported no main branch protection or
rulesets. The owner supplied the repository's Installed GitHub Apps screen showing no installed
apps. A follow-up authenticated read confirmed that GitHub Pages was disabled and that the
repository still had zero webhooks, deployments and workflows before the first push.
The implementation PR remains open for review. GitHub manual dispatch becomes available once
the workflow is present on the repository's default branch.

#### Changed files and decisions

- `.github/workflows/ci.yml` and `.node-version` configure the two verification jobs and the
  tested Node version. Keep check names stable for branch protection.
- `package.json` and `scripts/verify-database-types.mjs` add the read-only type comparison.
  The npm lock and generated database type snapshot are unchanged.
- `supabase/functions/deno.lock` pins the existing runtime graph.
  `supabase/functions/_shared/mock-ai.provider.ts` and
  `supabase/functions/_shared/mock-notification.provider.ts` document narrowly scoped Deno
  lint exceptions for async mock interfaces.
- `tests/e2e/foundation.spec.ts` retains a failed trace for the public page in CI. Authenticated
  and token-bearing workflows continue to use the existing restricted diagnostics.
- `README.md`, `docs/ci-cd.md`, `docs/deployment-preparation.md` and this tracker record local
  commands, verification stages, approvals and deferred deployment.

### 13 · Benchmarking and evaluation

[Milestone 13 specification](milestones/13_benchmarking_and_evaluation.pdf)

**State** · Intentionally deferred

**Dependencies** · 12, labeled synthetic fixtures, k6 and an authorized target, with provider approval for live comparisons  
**Completion criteria** · Evaluate 100 labeled extraction fixtures and 100 labeled RAG questions. Compare extraction providers and fallback. Benchmark non-AI APIs at 10, 25 and 50 concurrent users and measure manual versus AI-assisted task time including review. Report actual costs, methods, samples and limitations.

| ID | Check and expected outcome | Status |
| --- | --- | --- |
| V13.01 | Inspect 100 synthetic extraction fixtures and independent ground-truth labels covering required categories. | DEFERRED |
| V13.02 | With approval, compare OpenAI-only, Claude-only and fallback on accuracy, missing-field precision/recall, validity, latency, cost and fallback frequency. Label mocks. | DEFERRED · future live authorization and setup required |
| V13.03 | Run the 100-question RAG benchmark and record Recall@K, MRR, accuracy, grounding, citations, abstention, latency and cost. | DEFERRED |
| V13.04 | Run k6 at 10, 25 and 50 concurrent users on an authorized target. Capture median/p95, throughput and errors for non-AI APIs. | DEFERRED |
| V13.05 | Record raw paired task timings, human review time, sample size and reproducible time reduction. | DEFERRED |
| V13.06 | Recompute metrics from saved data, reconcile README, label blocked checks and report only measured results as achieved. | DEFERRED |

### 14 · Cloud deployment and smoke tests

[Milestone 14 specification](milestones/14_cloud_deployment_and_smoke_tests.pdf)

**State** · Intentionally deferred

**Dependencies** · 13, approved dedicated hosted Supabase and Vercel access, plus separate AWS authorization if used  
**Completion criteria** · Deploy tested code to the dedicated Supabase demo and Vercel. Verify Auth, private Storage, Realtime, Cron and functions. Restrict demo accounts, uploads, destructive actions and usage. Verify SES restrictions, logs and budgets if separately authorized.

| ID | Check and expected outcome | Status |
| --- | --- | --- |
| V14.01 | Confirm dedicated hosted project ref before `npx supabase db push`. Never reset hosted data. | DEFERRED |
| V14.02 | Deploy functions and inspect server-only secrets, RLS, buckets, Realtime, Auth and scheduled jobs. | DEFERRED |
| V14.03 | Deploy Vercel from the tested commit and verify HTTPS pages and Nitro APIs. | DEFERRED |
| V14.04 | Smoke-test hosted login, booking, intake, sample upload, review, assistant and live updates with controlled identities. | DEFERRED |
| V14.05 | Reject unauthorized access, arbitrary uploads and unrestricted recipients. Verify demo limits. | DEFERRED |
| V14.06 | If authorized, verify SES invocation and acceptance, AWS logs and budget alerts without exposing sensitive data. | DEFERRED · future live authorization and setup required |
| V14.07 | Check the visible fictional-data notice and browser network for key exposure, clinical claims and uncontrolled spend. | DEFERRED |

### 15 · Final handoff and portfolio

[Milestone 15 specification](milestones/15_final_handoff_and_portfolio.pdf) ·
[Final verification report and file inventory](final-verification.md)

**State** · Local handoff checkpoint on `milestone-15/final-handoff`

**Scope** · M01–12 are treated as completed for the approved local portfolio handoff. The owner's
explicit deferral of M13 and M14 supersedes the M15 dependency on deployment and benchmark
evidence. Historical live-provider, independent owner and other open checks retain their original
evidence and status.

**Completion gate** · The local handoff and functional verification passed. The raw npm audit
still reports five moderate entries and the predecessor evidence includes blocked checks.
Unconditional M15 completion remains open.

| ID | Status | Actual evidence |
| --- | --- | --- |
| V15.01 | PASS | Clean local clone, npm locked install, Nuxt 3.21.11, fresh isolated Supabase with 15 migrations and both base seeds. Mock Edge endpoints worked. Nuxt dev and built preview served the app on loopback. Studio was excluded in the verification stack. |
| V15.02 | PASS | Matched 64 Nitro route/actions and 23 public tables against the handlers and generated types. Matched the private rate-limit table against its migration. Checked Markdown links and reconciled worker settings and CI. Hosted comparison is deferred. |
| V15.03 | PASS | 152 unit tests, 4 integration tests, 503 SQL assertions and 29 Chromium tests passed. Both jobs on GitHub run 49179615697 at `ed1487a` succeeded. Full npm audit is recorded separately as FAIL. |
| V15.04 | PASS | Repository, CI workflow, badge and linked CI runs returned HTTP 200. Reviewed 19 compressed 1440 × 1000 synthetic Chromium captures. No deployed URL is available. |
| V15.05 | PASS | Rehearsed booking and intake, private upload and mock extraction, correction and staff approval, versioned Briar policy citation, mock dispatch and inbox, task transition, analytics and Mesa denial. |
| V15.06 | PASS | Checked nine resume bullets and four portfolio versions against source and verification evidence. Comparative benchmarks and deployment claims are absent. |
| V15.07 | BLOCKED | All records reviewed. The original live OpenAI/Claude and SES verification and independent owner confirmations remain open where recorded in M06–M10. Benchmarking and deployment are explicitly deferred below their respective milestones. |
| Q.01 | PASS | `npm run format:check` exited 0 on final documentation. |
| Q.02 | PASS | `npm run lint` and `npm run typecheck` exited 0. Deno lint and frozen checks passed for all three Edge entry points. |
| Q.03 | PASS | Inspected tracked and untracked file status, diff stats, file naming and scope. |
| Q.04 | PASS | Diff and new files reviewed, `git diff --check` passed. Redacted Gitleaks and exact-value scans found no credentials in the inspected publication candidates, output and test artifacts. |
| Q.05 | PASS | Test, integration, DB, generated types, Chromium/axe, Nuxt build, Deno audit and SAM template/package checks passed. First concurrent browser/SAM attempt encountered file changes and lock contention. Fresh locked install and separate SAM clone resolved it. |
| Q.06 | PASS | Updated docs and historical tracker with evidence, deferral and conditional external checks. CI gate still runs format, lint, typecheck and tests. |
| M15.AUDIT | FAIL | `npm audit` exited 1 reporting the same five moderate package entries as M11, with zero high or critical. Both CI audit variants at the high threshold exited 0. The M11 disposition is documented in the security audit. |
| M15.LIVE | BLOCKED | No real AI calls, live AWS/SES runs, confirmed delivery or hosted demo verification were authorized for this handoff. |

The [verification report](final-verification.md) records exact commands, coverage denominators,
audit disposition, CI evidence and the changed deliverables. Changed files are `README.md`,
`.env.example`, `docs/database-model.md`, this tracker and the new architecture, decision,
technology, API, setup, demo, interview, evaluation, portfolio, source walkthrough, gallery and
verification documents under `docs/`, with 19 JPEGs under `docs/assets/screenshots/`.


### 16 · UI/UX modernization

**State** · Complete for the approved local UI scope on `milestone-16/ui-ux-modernization`

**Scope** · The user-supplied brief is the milestone specification. Milestones 13 and 14
remain deferred. Milestone 15 retains its local checkpoint and historical verification
limitations. No server API, database, authorization, workflow logic, AI pipeline, notification
integration or dependency change was required.

| ID | Status | Actual evidence |
| --- | --- | --- |
| M16.01 | PASS | Verified installed Nuxt 3.21.11, Vue 3.5.47, Nuxt UI 3.3.7, Tailwind 4.3.5 and Chart.js 4.6.3. Reviewed the existing portal pages, tests, docs and synthetic screenshots against the supplied brief. |
| M16.02 | PASS | Recorded 22 Chromium screenshots with synthetic data, including mobile patient dashboard and open patient and staff navigation. The landing preview loaded the redesigned staff image. |
| M16.03 | PASS | `npm run test:e2e -- --reporter=line` reported 29 passed in 1.8 minutes. The first run detected a quick-action accessible-name mismatch. Correcting the link markup resolved it with the expanded axe assertions intact. Responsive and keyboard coverage included 375, 768, 1280, 1366 and 1920 px across selected routes. |
| M16.04 | PASS | `npm run build` completed. The built Node server returned HTTP 200 for the public landing page and all three role dashboards. Chromium reported zero console errors on those smoke paths and on the screenshot rehearsal. |
| Q.01 | PASS | `npm run format:check` reported all matched files use Prettier style. |
| Q.02 | PASS | `npm run lint` and `npm run typecheck` exited zero. |
| Q.03 | PASS | Reviewed Git status, diff stats and untracked files. Changes were scoped to presentation, accessibility tests and handoff evidence. |
| Q.04 | PASS | `git diff --check` passed. Gitleaks reported zero matches in the reviewed publication candidates and public build. Synthetic captures had no EXIF metadata. |
| Q.05 | PASS | 152 unit tests, 4 integration tests, 503 pgTAP assertions and 29 Chromium tests passed. Database types matched. Coverage measured 89.19% of critical lines and 51.84% of overall lines. |
| Q.06 | PASS | Updated the README, gallery and [modernization notes](ui-modernization.md), with the file inventory and scope of responsive, browser and visual checks. |

Changed areas include Nuxt icon and UI configuration, base CSS, login and legacy auth surfaces
through the shared AuthCard, landing and patient pages, portal layouts, Vue workflow components,
the existing accessibility test suite, screenshot assets and milestone documentation.


#### Full-project regression recheck

Ran against a fresh, isolated local Supabase project with the committed migrations and seeds.
The normal Playwright command and a temporary configuration pointing the same tests at the
built Nitro server exercised the same test cases. The previous screenshot dev server held
Nuxt's workspace lock on the first launch. Stopping that preview let the suite start and run
without test changes.

| Check | Status | Actual result |
| --- | --- | --- |
| `npm run test:e2e -- --reporter=line` | PASS | 29 tests passed in 2.0 minutes on the Nuxt development server. |
| Full Playwright suite against `node .output/server/index.mjs` | PASS | The same 29 tests passed in 1.3 minutes on the built Nitro server, including axe and the combined patient-to-staff workflow. |
| `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run build` | PASS | All exited 0. |
| `npm run test` and `npm run test:coverage` | PASS | 152 unit tests. Critical line coverage 982/1,101 (89.19%). Overall line coverage 1,039/2,004 (51.84%). |
| Integration, pgTAP and database type snapshot | PASS | 4 integration tests, 503 pgTAP assertions across 10 files, and a matching generated database type snapshot. |
| Deno lint, frozen check and frozen audit | PASS | 19 files linted, all three Edge entry points checked, and no known Deno dependency vulnerabilities reported. |
| AWS SAM validation, packaging and handler smoke | PASS | Template validated and built in a separate clone. The packaged handler returned `failed/invalid_payload` before SES. |
| Gitleaks source and production public-bundle scans | PASS | No matches in either scan. |
| Full npm audit | FAIL | Exit 1 with the five previously recorded moderate findings and zero high or critical findings. The production high-severity threshold exited 0. |
| Live AI, SES and cloud deployment | DEFERRED | Local verification used mock providers and synthetic records. Live provider calls and deployment remain outside the approved scope. |

The combined workflow covered booking, intake submission, private upload, mock extraction and
staff review, an assistant answer from the clinic's published policy, notification dispatch,
task transitions, analytics and tenant isolation. The other browser checks covered account
registration and recovery, invitations, rescheduling and cancellation, private realtime,
simultaneous writes and accessibility. Application source needed no changes for this recheck.

During the merge review, [hosted CI](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49195139509)
caught a definition-list accessibility error on the loaded analytics page at 1920 px. The shared
metric card now gives each definition group direct term and description children. The accessibility
suite waits for the metrics to render on analytics and the staff dashboard before scanning.

### December 16 interview workspace

**State** · Ready for the local interview. The setup refreshed the approved loopback project on
December 15, 2026, using the already deployed SES sandbox sender. The live delivery result will
come from an appointment event during the interview.

| Check | Status | Evidence |
| --- | --- | --- |
| Local reset and role setup | PASS | Local Storage deleted one old object through the Storage API. `npx.cmd --no-install supabase db reset` replayed 15 migrations and both seed files. The prepared stack had seven accounts and zero old Storage records. Chromium verified all seven sign-ins and the expected patient, staff and admin portals. The Harbor slot API returned 15, 11 and 11 slots for December 17, 18 and 21. |
| V07.08 | PASS | OpenAI `gpt-5.4-mini-2026-03-17` used 638 input and 303 output tokens, estimated at $0.001842, and remains available for review. Claude `claude-haiku-4-5-20251001` used 1,401 input and 333 output tokens, estimated at $0.003066. Staff approved a correction and verified that the original stayed intact. |
| V08.01, V08.03–V08.05, M08.L | PASS | Authenticated clinic staff published 19 policies per clinic. Each of the 38 chunks has a 1,536-dimensional live `text-embedding-3-small` vector. OpenAI cited Opening hours and Claude cited Arrival and check-in. Source requests returned HTTP 200 for Harbor and HTTP 404 from Mesa. The unsupported question returned `insufficient` with zero citations. Actual usage-based app estimates for indexing, extraction and answer checks totaled $0.006593. |
| V08.07 | PASS | `npm.cmd run assistant:evaluate -- --verbose` ran on the disposable mock stack. Each clinic passed 29 supported questions and four abstentions. Hybrid Recall@8 was 1.0000 for both clinics. Hybrid MRR@8 was 0.9080 for Harbor and 0.9483 for Mesa. |
| Local automatic dispatch | PASS | The disposable scheduler accepted one mock confirmation on its first attempt and left delivery unset. An expired schedule disabled itself and left the test job pending. The once-per-minute live schedule recorded a successful empty run. The secured worker returned HTTP 200 with `provider=ses` and `claimed=0`. |
| Live SES credentials | PASS | AWS verified the deployed Lambda permission with a no-send DryRun (HTTP 204), and the scoped IAM user had zero access keys after the exchange. The AWS session expires at 06:09 UTC on December 17. |
| Live SES delivery | BLOCKED | A fresh SES acceptance and inbox receipt await an actual interview appointment event. |
| Q.01 | PASS | `npm.cmd run format:check` passed in the clean verification checkout with the documentation changes. The main checkout traversal hit an access error in a pre-existing ignored SAM scratch path. |
| Q.02 | PASS | `npm.cmd run lint` and `npm.cmd run typecheck` exited 0 on Nuxt 3.21.11. |
| Q.03, Q.04, Q.06 | PASS | Reviewed `git status --short`, `git diff --stat`, `git diff --check`, and the full documentation diff. Changes for this setup are this entry and the live walkthrough in `docs/demo-guide.md`. Account details, policy exports and worker settings are private. |
| Q.05 | PASS | 154 unit tests, four mock-stack integration tests, 503 pgTAP assertions and 29 Chromium tests passed. The Nuxt production build completed. The first browser run hit the development server startup timeout, and the built-server run passed in 1.3 minutes. |

The prepared stack uses Harbor Dental and Mesa Dental, synthetic patient names, and ordinary service
labels. OpenAI is primary for extraction and Claude is primary for assistant answers. The local
schedule uses the dedicated Docker gateway with the dispatcher token in Vault. The hosted schedule
definition remains separate.

On December 16, the local interview schedule moved from one minute to 20 seconds.
`cron.job` reported an active `20 seconds` interval, and two successful runs in
`cron.job_run_details` started 20 seconds apart. The queue was empty at the time of the change.
The demo guide and private scheduler helper now use the same interval. The guide passed
`npx.cmd --no-install prettier --check docs/demo-guide.md`, and `git diff --check` passed.

#### Appointment board background refresh

The appointment board shows its loading message before the first result. Existing cards stay in
place while the list refetches after a live connection renews. The connection still reauthorizes
and fetches the current list on renewal.

- V04.06 · PASS · Chromium observed a second live stream request, held the resulting appointments
  fetch, and verified that the loading message stayed hidden and the card's position stayed fixed.
  A held initial request still showed loading feedback.
- Q.01–Q.06 · PASS · Formatting in the verification checkout, lint, typecheck, production build,
  154 unit tests, 503 pgTAP assertions, and four appointment and staff Chromium tests passed.
  The reused verification database first failed two notification assertions because of leftover
  test data. Resetting that disposable database resolved both failures. Reviewed
  `git status --short`, `git diff --stat`, and `git diff --check`. This UI fix changes
  `components/AppointmentBoard.vue` and this entry.

#### Staff dashboard work queue refresh

The work queue shows its loading message before the first result and keeps its rows visible during
subsequent refreshes.

- V10.06 · PASS · Chromium held the initial queue request and verified its loading message.
  After the live stream renewed, Chromium held the background request and verified that the queue
  row remained visible at the same position.
- Q.01–Q.06 · PASS · Formatting in the verification checkout, lint, typecheck, production
  build, 154 unit tests, and both staff operations Chromium tests passed. Reviewed
  `git status --short`, `git diff --stat`, and `git diff --check`. The fix changes
  `components/StaffDashboard.vue` and this entry.

#### Live refresh audit

Audited the appointment board, staff dashboards, and administrative Tasks and Work Queue views
that subscribe to the live stream. Task rows now remain visible during routine refreshes. The task
and overview buttons show progress for clicks, and trend charts keep their current drawing when
the refreshed values are identical.

- V10.06 · PASS · Chromium held requests across live renewals on Tasks, Work Queue, and the
  dashboard. Existing rows stayed visible and in position and the refresh buttons stayed steady.
  The dashboard chart kept its existing drawing for identical results and redrew after values
  changed.
- Q.01–Q.06 · PASS · Formatting in the verification checkout, lint, typecheck, production
  build, 154 unit tests, and both staff operations Chromium tests passed. Reviewed
  `git status --short`, `git diff --stat`, and `git diff --check`. The audit changed
  `components/StaffTasks.vue`, `components/StaffDashboard.vue`,
  `components/AnalyticsChart.vue`, and this entry.

#### Appointment count labels

The dashboard labels the daily total **Appointments today (including cancellations)** and the
future scheduled or confirmed count **Remaining visits today**.

- V10.03 · PASS · Chromium verified both labels and their corresponding API values and
  destination filters at 375 and 1440 pixels.
- Q.01–Q.06 · PASS · Formatting, lint, typecheck, production build, 154 unit tests, and
  three staff workflow and accessibility Chromium tests passed. Reviewed `git status --short`,
  `git diff --stat`, and `git diff --check`. The wording change updates
  `components/StaffDashboard.vue`, the two affected browser specs, and this entry.

#### Patient portal refresh audit

- V04.06 · PASS · At 375 pixels, Chromium held the background fetch after a live stream renewal
  on both Visits and Intake. The appointment cards stayed visible at the same position. The
  Overview appointment card also stayed in place across a 23-second observation.
- Patient Documents · PASS · `components/DocumentPortal.vue` keeps loaded rows visible while
  a refresh is in progress. Chromium paused the manual Documents request at 375 pixels and
  verified that the existing row stayed visible in the same position.
- Q.01–Q.06 · PASS · Formatting, lint, typecheck, production build, 154 unit tests, and four
  patient accessibility and private document Chromium tests passed. Reviewed
  `git status --short`, `git diff --stat`, and `git diff --check`. The patient portal fix
  changes `components/DocumentPortal.vue` and this entry.
