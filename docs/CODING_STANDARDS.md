# DentalFlow AI: mandatory coding standards

Apply these rules to every milestone. Merge into existing AGENTS.md and keep CLAUDE.md aligned; do not overwrite other project requirements.

## Formatting and tooling

Use ESLint and Prettier as the repository-wide standards. Commit compatible configuration, .editorconfig and ignore rules in Milestone 01. Use two-space indentation, UTF-8, LF, single quotes, no semicolons in TypeScript/Vue, trailing commas where supported, and a 100-character preferred line width. Configure format and format:check scripts. Avoid conflicting ESLint formatting rules; ignore generated output and generated database types. Format only relevant changes; never hand-edit generated files.

## File and directory naming

Use descriptive, consistent names. Vue components: PascalCase (AppointmentCard.vue). Nuxt route files and folders: kebab-case (staff/intake-review.vue), preserving framework conventions such as [id].vue and index.vue. Composables: useAppointments.ts. Services: appointment.service.ts; utilities: date-format.ts; schemas: intake.schema.ts; tests: appointment.service.test.ts and booking.spec.ts. SQL tables and columns: snake_case; migrations: timestamp_descriptive_name.sql. Edge Functions: kebab-case (process-document). Keep existing framework-required names. Avoid names such as final2.ts, temp.vue, misc.ts or helpers-new.ts.

## Readable implementation

Use camelCase for variables and functions, PascalCase for types/interfaces, UPPER_SNAKE_CASE for genuine constants. Prefer explicit domain names (availableSlots, clinicId, calculateAvailableSlots) over vague names (data1, x, handleStuff). Write small, focused functions with one responsibility, clear inputs and return types, and early returns where useful. Keep route handlers thin; place business logic in services and validation in schemas. Reuse components and logic without over-engineering. Remove unused imports, dead code, duplicate logic and temporary debug output.

## Type safety, comments and documentation

Keep TypeScript strict; avoid any, unsafe casts and non-null assertions unless justified. Validate untrusted input at boundaries. Use short comments to explain why a complex rule exists, not what obvious code does. Document non-obvious public interfaces, security rules, transactions and retry behavior. Update README and relevant docs when setup, APIs, database or architecture changes. Do not leave unexplained TODOs or placeholders in completed features.

## Consistency and change control

Read AGENTS.md and existing code before editing. Keep CLAUDE.md aligned. Do not introduce alternate naming patterns, redundant abstractions, unrelated rewrites or new libraries without justification. Preserve security and behavior while refactoring. In Milestone 01 establish these conventions; subsequent milestones must follow them and keep the formatter, lint and type checks passing.

## Mandatory verification

- **Q.01 | Formatting:** Run npm run format:check. Expected: exit 0; no formatting violations in supported source files. If needed, run npm run format on the intended changes and recheck the diff.
- **Q.02 | Lint and type safety:** Run npm run lint and npm run typecheck. Expected: exit 0; no new lint errors or warnings, no unexplained disables or unsafe types. Configure these scripts in Milestone 01.
- **Q.03 | Naming and organization:** Run git status --short and git diff --stat; inspect changed and new files. Expected: names follow the standards on the previous page, routes preserve framework conventions, and code lives in the correct layer. Review names manually; formatter success alone is not enough.
- **Q.04 | Readability and maintainability:** Review the full changed code, including untracked files. Expected: understandable names, focused functions, clear control flow, appropriate comments, no duplicated or dead code, no temporary debug logs, and no unrelated changes. Explain any justified exception in the status document.
- **Q.05 | Regression verification:** Run npm run test and npm run build, plus the milestone-specific checks. Expected: applicable commands exit 0, existing tests still pass, and no tests are skipped to hide failures. External-service checks stay BLOCKED until genuinely verified.
- **Q.06 | Documentation and evidence:** Check AGENTS.md, CLAUDE.md, relevant docs and docs/implementation-status.md. Expected: consistent rules, updated instructions, actual command outputs and PASS/FAIL/BLOCKED for Q.01-Q.06. From Milestone 12, CI must enforce format:check alongside lint, typecheck and tests.

Do not mark a milestone complete unless all original and code-quality checks pass. Record actual evidence and obtain approval before continuing.
