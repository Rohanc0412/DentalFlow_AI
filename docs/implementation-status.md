# DentalFlow AI implementation status

**Planning baseline, 2026-12-10.** All 15 milestones are awaiting implementation. Milestone 01
awaits user approval. Every later milestone requires verification of its immediate predecessor and
approval to start. The PDFs and [shared coding standards](CODING_STANDARDS.md) define the full
requirements. The summaries below track the dependencies and verification gates.

## Repository and documentation review

- Git reports an unborn `main` branch with zero configured remotes. The initial workspace
  contained the specification PDFs, the coding standards and empty `AGENTS.md` and `CLAUDE.md`
  files. There is no package manifest, lockfile, application scaffold, Supabase project or test
  suite.
- Reviewed all 64 pages across 15 PDFs using a local text extractor. The two standardized addendum
  pages were checked across all PDFs and match one another by section.
- This preparation added project instructions in [AGENTS.md](../AGENTS.md), a Claude Code import
  and instructions in [CLAUDE.md](../CLAUDE.md), and this tracker.
- A read-only tool preflight ran for V01.01. Application, database, browser, CI, benchmark and
  live-service checks have not run.

## Dependencies and specification questions

| Milestones | Finding and planning interpretation |
| --- | --- |
| 01 | The workstation reports Node.js `v24.18.0`, npm `11.16.0` via `npm.cmd`, and Git `2.55.0.windows.1`. Validate Node against the selected Nuxt 3 packages under the PDF's compatible-runtime allowance. Docker CLI `29.6.2` is installed. `docker version` exited 1 because the Docker Desktop Linux engine endpoint was unavailable. Restore the local engine for V01.01 and local Supabase verification. |
| 01, 07–09 | The foundation PDF gives an illustrative environment contract. Verify exact Nuxt module variable names against the selected locked versions and document separate worker secret configuration. Local development and CI use mocks. Live verification needs explicit authorization and credentials through the designated secret stores. |
| 02–03 | The schema comes before fully implemented tenant policies. Keep newly created tables unavailable to public and ordinary client roles until intended policies and grants are in place. Verify this in V02.06. |
| 02, 08 | The early data model lists a knowledge embedding field. M08 specifies enabling pgvector and using `vector(1536)` for the default model. The PDFs leave the M02 field representation and migration transition unspecified. Resolve the schema boundary while preserving both milestones' checks. |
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

Each row applies to every milestone and is **BLOCKED** pending its approved implementation. The
repository inventory above is planning evidence. The shared standards govern the eventual full
quality review, including all untracked changes and milestone-specific checks.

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

**State** · Implementation approved and in progress  
**Dependencies** · Existing Git repository, local toolchain and user approval  
**Completion criteria** · Scaffold Nuxt 3 with compatible locked dependencies, strict TypeScript, environment validation, local mocks, formatting, lint, unit and E2E scripts. Start local Supabase and document a clean setup with a real smoke test and a tracked lockfile.

#### Implementation checklist

1. [ ] Read the project sources, inspect Git and the workspace, verify Node/npm/Git/Docker and
   VS Code, and establish an initial commit and milestone feature branch.
2. [ ] Scaffold the official Nuxt 3 starter in the existing repository and preserve project docs.
3. [ ] Install and lock the compatible Nuxt/Vue, Supabase, Zod, provider SDK, date, Nuxt UI and
   Tailwind packages, plus TypeScript, ESLint, Prettier, Vitest, Playwright, Supabase CLI and Faker.
4. [ ] Establish strict TypeScript, lint and format rules, environment and artifact ignore rules,
   npm scripts, private runtime config, validated environment values and default mock behavior.
5. [ ] Initialize the local Supabase project, start it with Docker and check DB, Auth and Studio.
6. [ ] Add meaningful unit and browser smoke tests and document setup from a fresh clone.
7. [ ] Run V01.01–V01.07 and Q.01–Q.06, fix failures, repeat the completion gate and record
   commands, observed outcomes, supporting evidence and any remaining blockers.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V01.01 | Tool versions succeed and Docker server responds. | FAIL · Docker server unavailable in preflight |
| V01.02 | `npm ls nuxt` reports major version 3. | BLOCKED |
| V01.03 | `npx supabase start` and `npx supabase status` show local DB, Auth and Studio. | BLOCKED |
| V01.04 | `npm ci`, lint, typecheck, test and build succeed with a real smoke test. | BLOCKED |
| V01.05 | `npm run dev` renders `http://localhost:3000` without console or server errors. | BLOCKED |
| V01.06 | Check `.env` is ignored, `.env.example` and `package-lock.json` are tracked, and the diff contains no secrets or generated artifacts. | BLOCKED |
| V01.07 | Repeat README setup in a fresh clone with local Supabase and mocks, without paid credentials. | BLOCKED |

### 02 · Database migrations and data model

[Milestone 02 specification](milestones/02_database_migrations_and_data_model.pdf)

**State** · Not started  
**Dependencies** · 01 and local Supabase  
**Completion criteria** · Create the full specified schema, including both job tables, with UUIDs, tenant-consistent foreign keys, integrity constraints and indexes. Seed two fictional clinics and reproducible identities. Commit generated types and keep tables inaccessible until their policies are ready.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V02.01 | Local-only `npx supabase db reset` applies migrations and seed from empty. | BLOCKED |
| V02.02 | `npx supabase gen types typescript --local` matches committed `types/database.types.ts` and typecheck passes. | BLOCKED |
| V02.03 | Local Studio shows all specified tables and relationships, including both job tables. | BLOCKED |
| V02.04 | Rollback tests reject duplicate membership, invalid duration or time ranges, and cross-clinic foreign keys. | BLOCKED |
| V02.05 | Query indexes and verify two reproducible synthetic clinic fixture sets. | BLOCKED |
| V02.06 | `npx supabase test db` passes and no table is publicly readable. | BLOCKED |

### 03 · Authentication and tenant authorization

[Milestone 03 specification](milestones/03_authentication_and_tenant_authorization.pdf)

**State** · Not started  
**Dependencies** · 02 and two clinics with seeded role identities  
**Completion criteria** · Implement patient-only registration, verification, login, logout, reset and protected invitations. Derive roles from clinic membership. Enforce server authorization and role-specific RLS on exposed tables and Storage. Record audit metadata and verify a fresh reset and generated types.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V03.01 | Register with forged `role=admin` metadata and confirm patient-only access. | BLOCKED |
| V03.02 | Log in and out as each seeded role and verify direct protected navigation. | BLOCKED |
| V03.03 | Unauthenticated or forged-ID API requests return 401 or 403/404 without exposure or mutation. | BLOCKED |
| V03.04 | `npx supabase test db` proves ownership and cross-patient/cross-clinic read and write isolation. | BLOCKED |
| V03.05 | Patient and other-clinic admin grants fail. Same-clinic admin grant succeeds. | BLOCKED |
| V03.06 | Audit metadata is present and browser bundle/network contain no privileged keys or sensitive content. | BLOCKED |

### 04 · Appointment scheduling and Realtime

[Milestone 04 specification](milestones/04_appointment_scheduling_and_realtime.pdf)

**State** · Not started  
**Dependencies** · 03, plus the appointment and notification job schema from 02  
**Completion criteria** · Implement service and provider availability, clinic-aware booking, rescheduling, cancellation and staff status changes. Enforce half-open overlap protection in Postgres, create outbox rows transactionally, and deliver authorized Realtime updates.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V04.01 | Book through the patient UI and confirm server-derived duration, correct clinic time and an outbox row. | BLOCKED |
| V04.02 | Two concurrent overlaps yield exactly one active appointment and one 409 response. | BLOCKED |
| V04.03 | Past, out-of-window, invalid-duration and cross-clinic requests leave no appointment or orphan job. | BLOCKED |
| V04.04 | Reschedule and cancel, verifying persisted time, invalidated reminders and a freed slot. | BLOCKED |
| V04.05 | Reject patient check-in/completion and invalid staff transitions. Accept valid staff transitions. | BLOCKED |
| V04.06 | Across two browser sessions, authorized staff receive live updates and unrelated patients and clinics receive no private data. | BLOCKED |
| V04.07 | Timezone, DST and adjacent half-open slot tests pass. | BLOCKED |

### 05 · Digital patient intake

[Milestone 05 specification](milestones/05_digital_patient_intake.pdf)

**State** · Not started  
**Dependencies** · 04, booked appointments and patient ownership  
**Completion criteria** · Deliver a multi-step synthetic intake with shared Zod validation, draft and submission APIs, immutable submitted versions, and an authorized staff queue with missing fields, review notes, corrections and audit events.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V05.01 | An incomplete draft persists after reload and resumes for its owner. | BLOCKED |
| V05.02 | Missing required fields produce field errors through both UI and direct API. | BLOCKED |
| V05.03 | A valid submission appears with its appointment and original version in the staff queue. | BLOCKED |
| V05.04 | Changes requested, resubmission and approval work with earlier versions preserved. | BLOCKED |
| V05.05 | Reject edits to approved or submitted records outside the correction workflow. | BLOCKED |
| V05.06 | Unrelated patients and cross-clinic staff cannot view or change intake. Audit events contain metadata only. | BLOCKED |

### 06 · Private document storage and jobs

[Milestone 06 specification](milestones/06_private_document_storage_and_jobs.pdf)

**State** · Not started  
**Dependencies** · 05, plus Storage authorization and document/job schema  
**Completion criteria** · Create private patient and knowledge buckets, validate supported 10 MB uploads and protect access with short-lived signed URLs. Persist metadata and a durable leased job, support cleanup, controlled deletion and retries, and provide the staff original-file view and extraction placeholder.

| ID | Check and expected outcome | Baseline |
| --- | --- | --- |
| V06.01 | Synthetic PDF, PNG, JPEG and text uploads each create one private object, metadata record and pending job. | BLOCKED |
| V06.02 | Reject oversized, signature-mismatched and path-traversal uploads without leaving orphan objects or metadata. | BLOCKED |
| V06.03 | Anonymous, unrelated and cross-clinic access fails. Authorized signed URLs work and expire. | BLOCKED |
| V06.04 | A failure before DB commit removes the uploaded object or records durable cleanup. | BLOCKED |
| V06.05 | Only one worker claims a job. An expired lease can recover within the retry limit. | BLOCKED |
| V06.06 | Retries preserve valid states and prevent duplicate active jobs or extraction results. | BLOCKED |
| V06.07 | Review hosted upload design for sample-only uploads or disabled arbitrary uploads. | BLOCKED |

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
