# DentalFlow AI project instructions

## Scope and milestone workflow

DentalFlow AI is a multi-clinic dental operations demo for patients, clinic staff and clinic
administrators. Use exclusively synthetic patient data in fixtures, uploads, benchmarks, logs,
screenshots and demos. Keep public demos visibly labeled as fictional and prohibit clinical use.

- Before editing, inspect the repository and Git state. Read the approved milestone PDF in
  `docs/milestones/`, [the coding standards](docs/CODING_STANDARDS.md) and
  [the implementation tracker](docs/implementation-status.md). Read dependency milestones when
  changing shared contracts. Each PDF and the shared standards jointly define the completion gate.
- Follow the numbered dependency order and work only on the approved milestone. Resolve blockers
  and obtain user approval before starting the next milestone. Milestone 01 requires approval
  before implementation. Keep later feature work out of the current milestone.
- Preserve existing requirements and unrelated changes. Record unresolved conflicts and missing
  dependencies in the tracker. Check the primary milestone source before making a decision that
  would change scope, acceptance criteria or the implementation sequence.
- Use feature branches as specified in Milestone 01. Keep `CLAUDE.md` aligned with these rules.

## Architecture and data integrity

- Use Nuxt **3**, Vue, and strict TypeScript. Verify the installed Nuxt major version and commit
  the npm lockfile. Use compatible Nuxt UI and Tailwind packages. Vue pages and components render
  workflows. Nitro API handlers validate with Zod, authorize requests and delegate domain logic to
  focused services. Share schemas where client and server rules agree.
- Use Supabase for Postgres, Auth, private Storage, Realtime, Edge Functions and Cron. Place schema
  changes in ordered migrations. Use UUIDs, constraints, indexes and tenant-consistent references.
  Seed two fictional clinics and reproducible identities. Generate and commit database types from
  local Supabase. Keep newly created tables inaccessible until role-specific policies are ready.
- Use UTC appointment timestamps and clinic timezones for slot generation and display. Derive
  duration on the server. Enforce non-overlap in Postgres with half-open ranges and return HTTP 409
  on conflicts. Keep booking, appointment changes and outbox writes transactional. Invalidate
  stale reminders. Keep Realtime subscriptions authorized and release them when views unmount.
- Preserve submitted intake versions and original AI extractions. Keep staff corrections and
  approval distinct from the originals. Use private uploads with generated paths, type/signature
  and size validation, short-lived signed URLs, and cleanup or durable recovery for orphan files.
- Use atomic claims, expiring leases, unique idempotency keys and bounded retries for background
  jobs. Keep Edge Function adapters compatible with their runtime and independent of Nuxt runtime
  modules. Use typed OpenAI, Claude fallback and deterministic mock adapters, validate structured
  results and require authorized staff review before approval.
- Limit the patient assistant to published fictional clinic policies. Use clinic-scoped pgvector
  and full-text retrieval with reciprocal rank fusion, validate citations against retrieved context,
  and abstain or escalate when evidence is insufficient. Treat documents and prompts as untrusted.
  Exclude patient files and arbitrary database tools. Prohibit diagnosis and treatment advice.
- Dispatch notifications via secured Supabase scheduling and a TypeScript AWS Lambda with SESv2,
  defined in AWS SAM. Use approved templates and allowlisted recipients. Track SES acceptance and
  confirmed delivery distinctly. Treat ambiguous send failures as uncertain and avoid blind retries.
- Aggregate staff metrics in clinic-scoped SQL with explicit denominators and clinic-local day
  boundaries. Apply the same tenant authorization to dashboards, filters and analytics API calls.

## Authorization and secrets

- Treat database clinic memberships as the source of roles. Public registration grants patient
  access only. A protected same-clinic administrator operation grants elevated roles. Check the
  authenticated session, tenant, ownership, permissions and requested state transition server-side.
  Use explicit RLS policies for exposed tables and Storage, with authenticated Supabase clients for
  routine operations. Treat UI route middleware as navigation support.
- Keep credentials in private runtime configuration or the designated worker secret store. Reserve
  privileged clients for trusted server operations and scope AWS permissions to the required
  resources. Commit only placeholder values in `.env.example` and ignore real environment files.
  Limit public Supabase configuration to the project URL and publishable key. Keep privileged keys,
  private data and sensitive content out of source, browser bundles, responses, logs, audit events,
  email, screenshots and test artifacts. Record audit metadata for role changes, bookings, reviews
  and document access.
- Validate and bound untrusted inputs, protect write origins as appropriate, enforce rate limits and
  timeouts, render content safely and return sanitized errors. Restrict hosted demos to controlled
  accounts, sample files, limited destructive actions and monitored usage.
- Reset only the local Supabase database. Verify the dedicated demo project before a hosted schema
  push. Keep preview and hosted demo databases separate. Obtain approval before creating or
  deploying hosted resources, running live billable provider checks or sending real email.

## Coding standards

- Use ESLint, Prettier and `.editorconfig`. Use UTF-8, LF, two spaces, a preferred 100-character
  line width, single quotes, no semicolons in TypeScript/Vue and trailing commas where supported.
  Establish `format` and `format:check` in Milestone 01. Avoid conflicting formatting rules. Exclude
  generated output and generated database types from formatting and linting. Format only relevant
  changes and regenerate generated files through tooling.
- Use PascalCase Vue component filenames, kebab-case Nuxt routes and directories with framework
  exceptions such as `index.vue` and `[id].vue`, `useAppointments.ts` composables,
  `appointment.service.ts` services, `date-format.ts` utilities, `intake.schema.ts` schemas,
  `appointment.service.test.ts` unit tests and `booking.spec.ts` E2E specs. Use snake_case SQL
  identifiers, `timestamp_descriptive_name.sql` migrations and kebab-case Edge Functions.
- Use descriptive camelCase names for variables and functions, PascalCase for types and interfaces,
  and UPPER_SNAKE_CASE for constants. Prefer focused functions, clear inputs and return types, and
  straightforward control flow. Reuse existing logic where appropriate. Avoid duplicate code,
  unnecessary abstractions, unjustified dependencies, unrelated rewrites and temporary debug output.
- Keep TypeScript strict. Justify any necessary `any`, unsafe cast or non-null assertion. Validate at
  trust boundaries. Explain non-obvious decisions, interfaces, security rules, transactions and
  retries. Update README and relevant docs when setup, APIs, schema or architecture change. Remove
  dead code, unused imports and unexplained placeholders from completed features.

## Verification and completion

- Run every applicable `Vxx.xx` check from the active PDF and the shared `Q.01` through `Q.06`
  checks. Use the repository root unless a check specifies another path. Use local Supabase,
  synthetic fixtures and mocks for routine tests and CI. Keep any approved live check distinct from
  its local or mocked counterpart.
- Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run test` and
  `npm run build`, plus the milestone-specific database, integration, E2E or manual checks. Inspect
  `git status --short`, `git diff --stat` and the full changes, including untracked files, for naming,
  maintainability, scope and secrets. Enforce `format:check` alongside lint, typecheck and tests in
  GitHub Actions from Milestone 12.
- Record each check in `docs/implementation-status.md` as `PASS`, `FAIL` or `BLOCKED` with the
  actual command output or redacted evidence, and record the changed files. Include the reason for
  blocked checks and any justified exceptions. Preserve actual test counts and metrics. Keep
  targets, mock results, live results and externally unverified claims clearly labeled.
- Mark a milestone complete only after all required verification passes. Report local or mock
  readiness as a checkpoint while required external verification is pending. Obtain user approval
  before continuing.
