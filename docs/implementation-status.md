# DentalFlow AI implementation status

**Updated 2026-12-13.** The project owner reported Milestones 01–05 complete when authorizing
Milestone 06. The earlier verification records are preserved below.
Milestones 02–15 require verification of their immediate predecessor and approval to start. The
PDFs and [shared coding standards](CODING_STANDARDS.md) define the full requirements. The records
below track dependencies, verification and evidence.

## Repository and documentation review

- The initial Git repository had an unborn `main` branch and zero configured remotes. The workspace
  contained the specification PDFs, the coding standards and empty `AGENTS.md` and `CLAUDE.md`
  files. The package manifest, lockfile, application scaffold, Supabase project and tests were added
  in Milestone 01 on `milestone-01/foundation`.
- Reviewed all 64 pages across 15 PDFs using a local text extractor. The two standardized addendum
  pages were checked across all PDFs and match one another by section.
- This preparation added project instructions in [AGENTS.md](../AGENTS.md), a Claude Code import
  and instructions in [CLAUDE.md](../CLAUDE.md), and this tracker.
- The Milestone 01 record below contains the current local verification evidence. CI, benchmarking
  and approved live-service verification belong to later milestones.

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

**State** · Implemented and locally verified on `milestone-04/appointment-scheduling`. Independent
manual confirmation is pending.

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
| M04.M | Independent manual verification with the browser, PowerShell, and Studio. | The project owner confirms the walkthrough and expected results. | Project-owner confirmation is pending. The browser suite and rollback SQL verified the automated counterparts. | BLOCKED | [Manual browser checks](appointments.md#manual-browser-checks). |

Earlier isolated regression runs encountered a stale Auth template mount after Nuxt regenerated
its build folder. Restarting the disposable stack from its stable test directory restored the
templates. The final run passed the original confirmation and recovery assertions. The cleanup
query reported `0:0:0` for test appointments, windows, and Auth users before the stack was stopped.

### 05 · Digital patient intake

[Milestone 05 specification](milestones/05_digital_patient_intake.pdf)

**State** · Implemented and verified locally on `milestone-05/digital-patient-intake`. Independent
project-owner verification was pending at the local checkpoint. The project owner subsequently
reported Milestone 05 complete when authorizing Milestone 06.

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
| M05.M | Project owner follows the [independent manual walkthrough](intake.md#independent-powershell-browser-and-studio-verification) | Owner confirms browser, mobile, PowerShell and Studio results | Independent confirmation has not been supplied. The Chromium and database counterparts ran locally | BLOCKED | Pending project-owner confirmation |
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

This is a local checkpoint. Milestone 05 remains open pending independent confirmation.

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
  The independent project-owner walkthrough remains pending.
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

### 07 · AI extraction and human review

[Milestone 07 specification](milestones/07_ai_extraction_and_human_review.pdf)

**State** · Not started  
**Dependencies** · 06, private storage and leased document jobs, with the task table from 02  
**Completion criteria** · Implement typed OpenAI, Claude fallback and deterministic mock adapters, bounded parsing and structured validation. Process jobs through an authenticated Edge Function, retain original results and model metadata, and require authorized human correction and approval.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V07.01 | A complete mock fixture matches expected fields and enters `review_required`. | BLOCKED |
| V07.02 | Missing and ambiguous values produce correct nulls and flags without invented data. | BLOCKED |
| V07.03 | Malformed output, timeouts and transient failures exercise validation, bounded retry or fallback and visible errors. | BLOCKED |
| V07.04 | Repeated and concurrent worker invocations produce one durable result and one review task. | BLOCKED |
| V07.05 | Unsupported and over-limit fixtures are rejected or deferred without a stuck job. | BLOCKED |
| V07.06 | Authorized staff preserve original AI output while saving verified fields and audit metadata. | BLOCKED |
| V07.07 | Unauthorized worker calls and cross-clinic review are denied without file or credential exposure. | BLOCKED |
| V07.08 | With permission, run one live OpenAI and one Claude smoke test and record model, validation, latency and cost. | BLOCKED · live authorization and setup pending |

### 08 · Grounded RAG patient assistant

[Milestone 08 specification](milestones/08_grounded_rag_patient_assistant.pdf)

**State** · Not started  
**Dependencies** · 07 and tenant authorization, published knowledge and an embedding adapter  
**Completion criteria** · Seed about 30 fictional policy articles. Ingest and publish safely with pgvector and full-text search, combine results with reciprocal rank fusion, and validate citations. Provide authorized chat with quotas, safe rendering, abstention and staff escalation.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V08.01 | A synthetic article publishes only after ingestion and has correct chunk metadata and dimensions. | BLOCKED |
| V08.02 | Forced embedding failure leaves no partial document retrievable and retry is safe. | BLOCKED |
| V08.03 | A policy question and paraphrase match approved evidence and cite only retrieved sources. | BLOCKED |
| V08.04 | Unpublished and other-clinic material never appears in chunks or citations. | BLOCKED |
| V08.05 | Unsupported, medical and urgent prompts lead to appropriate abstention or escalation without diagnosis or treatment. | BLOCKED |
| V08.06 | Instruction-like fixture text is treated as data without exposing secrets or private files. | BLOCKED |
| V08.07 | Record Recall@K and MRR for labeled keyword, vector and hybrid retrieval runs. | BLOCKED |
| V08.08 | Excess input or request quota is rejected safely and the UI shows a useful error. | BLOCKED |

### 09 · AWS notification outbox

[Milestone 09 specification](milestones/09_aws_notification_outbox.pdf)

**State** · Not started  
**Dependencies** · 08 for sequence, 04 for transactional outbox, and SAM CLI for local verification  
**Completion criteria** · Extend event handling for confirmations, appointment changes and intake reminders. Use atomic due-job claims, safe retries, Supabase Cron and a secured dispatcher. Build a mock sender and an allowlisted SESv2 Lambda with scoped IAM. Track acceptance and uncertain sends.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V09.01 | Booking, rescheduling and cancellation create correct jobs and atomically invalidate stale reminders. | BLOCKED |
| V09.02 | Mock dispatch processes only due jobs and stores accepted status and message ID. | BLOCKED |
| V09.03 | Concurrent dispatch avoids duplicate claims, bounds transient retries and avoids blind resend of uncertain sends. | BLOCKED |
| V09.04 | Lambda rejects malformed payloads and unapproved recipients before sending. | BLOCKED |
| V09.05 | `sam validate` and `sam build` succeed from `aws/`. | BLOCKED |
| V09.06 | Verify invoker and SES sender scope and absence of credentials or medical content in email and logs. | BLOCKED |
| V09.07 | With permission, deploy SAM and send to a verified SES sandbox recipient. Record invocation and acceptance separately from delivery. | BLOCKED · live authorization and setup pending |

### 10 · Staff operations and analytics

[Milestone 10 specification](milestones/10_staff_operations_and_analytics.pdf)

**State** · Not started  
**Dependencies** · 09, plus appointment, intake, extraction, assistant and notification events  
**Completion criteria** · Support task creation, assignment, filters and staff transitions. Aggregate accurate clinic-scoped KPIs with defined denominators and clinic-day boundaries. Provide paginated analytics APIs and a responsive live dashboard.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V10.01 | Intake submission and extraction failure create the right clinic tasks with correct priorities and no duplicates. | BLOCKED |
| V10.02 | Authorized task transitions persist and invalid or unauthorized transitions fail. | BLOCKED |
| V10.03 | Hand-calculated fixtures match counts, rates, latency and notification acceptance, including zero denominators. | BLOCKED |
| V10.04 | Date filters use correct clinic-midnight boundaries. | BLOCKED |
| V10.05 | Another clinic cannot access analytics. Pagination and filters work. | BLOCKED |
| V10.06 | Mobile and desktop dashboards update across authorized sessions without duplicate subscriptions. | BLOCKED |

### 11 · Quality, security and automated testing

[Milestone 11 specification](milestones/11_quality_security_and_automated_testing.pdf)

**State** · Not started  
**Dependencies** · 10 and the preceding application workflows  
**Completion criteria** · Standardize API responses and security controls. Verify responsive and keyboard use. Expand Vitest, local Supabase integration and RLS, and mocked Playwright coverage. Measure the 85% critical-logic coverage target.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V11.01 | Lint, typecheck, unit tests and coverage succeed. Record actual counts and coverage with no skipped critical tests. | BLOCKED |
| V11.02 | DB and authenticated integration tests cover ownership, tenant isolation, races, job claims and stale reminders. | BLOCKED |
| V11.03 | Mocked `npm run test:e2e` covers booking, intake, upload, AI review, assistant, Realtime and unauthorized access. | BLOCKED |
| V11.04 | Invalid inputs and absent or forged sessions receive appropriate sanitized 400/401/403/404/409 responses. | BLOCKED |
| V11.05 | Inspect 375, 768, 1366 and 1920 px widths and test keyboard navigation, labels, focus and contrast. | BLOCKED |
| V11.06 | Inspect logs and outbound traffic for sensitive data and live AI or SES calls. | BLOCKED |
| V11.07 | Compare actual critical-logic coverage with 85% and record and address any gap or record its acceptance. | BLOCKED |

### 12 · GitHub Actions CI/CD

[Milestone 12 specification](milestones/12_github_actions_ci_cd.pdf)

**State** · Not started  
**Dependencies** · 11, GitHub repository and supported branch/environment controls  
**Completion criteria** · Run format checking, lint, typecheck, tests, build, Supabase integration and Playwright in CI with pinned reviewed actions, a lockfile, mocks and redacted failure artifacts. Gate deployment on checks and isolate preview and demo environments.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V12.01 | Run `npm ci` and all documented scripts from a clean checkout with mocks. | BLOCKED |
| V12.02 | A test pull request triggers all jobs and records passing logs. | BLOCKED |
| V12.03 | A deliberate failing test on a disposable branch blocks CI and merge/deploy where supported. Revert the test change. | BLOCKED |
| V12.04 | Capture a Playwright trace or screenshot from a deliberate failure without secrets or real data. | BLOCKED |
| V12.05 | Preview cannot mutate demo DB and ordinary CI makes no paid calls. | BLOCKED |
| V12.06 | Verify branch rules and deployment gate. Document unsupported settings. | BLOCKED |

### 13 · Benchmarking and evaluation

[Milestone 13 specification](milestones/13_benchmarking_and_evaluation.pdf)

**State** · Not started  
**Dependencies** · 12, labeled synthetic fixtures, k6 and an authorized target, with provider approval for live comparisons  
**Completion criteria** · Evaluate 100 labeled extraction fixtures and 100 labeled RAG questions. Compare extraction providers and fallback. Benchmark non-AI APIs at 10, 25 and 50 concurrent users and measure manual versus AI-assisted task time including review. Report actual costs, methods, samples and limitations.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V13.01 | Inspect 100 synthetic extraction fixtures and independent ground-truth labels covering required categories. | BLOCKED |
| V13.02 | With approval, compare OpenAI-only, Claude-only and fallback on accuracy, missing-field precision/recall, validity, latency, cost and fallback frequency. Label mocks. | BLOCKED · live authorization and setup pending |
| V13.03 | Run the 100-question RAG benchmark and record Recall@K, MRR, accuracy, grounding, citations, abstention, latency and cost. | BLOCKED |
| V13.04 | Run k6 at 10, 25 and 50 concurrent users on an authorized target. Capture median/p95, throughput and errors for non-AI APIs. | BLOCKED |
| V13.05 | Record raw paired task timings, human review time, sample size and reproducible time reduction. | BLOCKED |
| V13.06 | Recompute metrics from saved data, reconcile README, label blocked checks and report only measured results as achieved. | BLOCKED |

### 14 · Cloud deployment and smoke tests

[Milestone 14 specification](milestones/14_cloud_deployment_and_smoke_tests.pdf)

**State** · Not started  
**Dependencies** · 13, approved dedicated hosted Supabase and Vercel access, plus separate AWS authorization if used  
**Completion criteria** · Deploy tested code to the dedicated Supabase demo and Vercel. Verify Auth, private Storage, Realtime, Cron and functions. Restrict demo accounts, uploads, destructive actions and usage. Verify SES restrictions, logs and budgets if separately authorized.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V14.01 | Confirm dedicated hosted project ref before `npx supabase db push`. Never reset hosted data. | BLOCKED |
| V14.02 | Deploy functions and inspect server-only secrets, RLS, buckets, Realtime, Auth and scheduled jobs. | BLOCKED |
| V14.03 | Deploy Vercel from the tested commit and verify HTTPS pages and Nitro APIs. | BLOCKED |
| V14.04 | Smoke-test hosted login, booking, intake, sample upload, review, assistant and live updates with controlled identities. | BLOCKED |
| V14.05 | Reject unauthorized access, arbitrary uploads and unrestricted recipients. Verify demo limits. | BLOCKED |
| V14.06 | If authorized, verify SES invocation and acceptance, AWS logs and budget alerts without exposing sensitive data. | BLOCKED · live authorization and setup pending |
| V14.07 | Check the visible fictional-data notice and browser network for key exposure, clinical claims and uncontrolled spend. | BLOCKED |

### 15 · Final handoff and portfolio

[Milestone 15 specification](milestones/15_final_handoff_and_portfolio.pdf)

**State** · Not started  
**Dependencies** · 14, published links where available, and actual verification and evaluation evidence  
**Completion criteria** · Deliver reproducible setup and architecture, database, API, security, AI, AWS and evaluation documentation, synthetic screenshots, a five-minute demo script and verified links where available. Substantiate portfolio claims and disclose limitations.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V15.01 | Follow README from a clean clone through setup, migrations, mocks and tests. | BLOCKED |
| V15.02 | Compare docs, diagrams, APIs, environment names and commands against the repository and deployed configuration. | BLOCKED |
| V15.03 | Run full regression and inspect CI. Record actual passing results, failures and unexecuted checks. | BLOCKED |
| V15.04 | Open published links and inspect screenshots for fictional data and no secret exposure. | BLOCKED |
| V15.05 | Rehearse five-minute booking, review, assistant and notifications demo and label mock versus live behavior. | BLOCKED |
| V15.06 | Compare resume claims with code, tests and benchmark evidence. | BLOCKED |
| V15.07 | Review all 15 records and confirm each required result has evidence. Unresolved items prevent unconditional completion. | BLOCKED |
