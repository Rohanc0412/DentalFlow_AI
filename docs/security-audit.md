# Milestone 11 quality and security audit

## Pre-implementation checklist

The Milestone 11 specification governs this review. The owner approved proceeding with M10.M
pending. The feature branch carries the existing Milestone 10 worktree.

- [x] Inventory Git changes, repository layers, local tooling and available mock suites.
- [x] Confirm formatting, lint, type checks, unit tests, build, database assertions and browser
      baseline before editing application files.
- [x] Inspect every REST handler and document method, inputs, output and applicable authorization.
- [x] Compare authentication, role and ownership checks with RLS, Storage, SQL functions, grants
      and Realtime policies. Exercise successful and denied requests with synthetic identities.
- [x] Verify request origins, byte limits, timeouts, rate limits, headers, cookies, error output
      and redacted logs. Measure controls at the HTTP boundary.
- [x] Check booking overlap, intake revision history, file lifecycle, extraction review, policy
      citations, job claiming, stale reminders and analytics against existing fixtures and local tests.
- [x] Inspect provider configuration, runtime and AWS permissions. Exercise mocks and review logs.
- [x] Triage advisories by reachability, scan source and build output for secrets, and validate
      reproducibility of migrations and generated database types.
- [x] Run keyboard and responsive workflows at 375, 768, 1366 and 1920 px. Measure accessibility,
      build output and critical TypeScript coverage.
- [x] Repeat the full suite, review the scoped diff, and record results and remaining limitations.

## Baseline on 2026-12-13

| Check                  | Observed result                                                                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toolchain              | Node 24.18.0, npm 11.16.0, Nuxt 3.21.11, Vitest 5.1.2 and Supabase CLI 3.6.0. PowerShell blocks npm.ps1, so verification used npm.cmd and npx.cmd.                          |
| Format, lint and types | Exit 0 for each. Format reported all matched files use Prettier style.                                                                                                      |
| Vitest                 | 99 passed in 7 files, 772 ms. Zero failed or skipped. Coverage command and provider were absent.                                                                            |
| PostgreSQL             | 14 migrations and both ordinary seeds applied on a fresh local stack. pgTAP passed 496 assertions across 9 files in 1 second. Zero failed or skipped.                       |
| Playwright             | 23 passed in 1.5 minutes with one Chromium worker and mock providers. Zero failed or skipped. The output included a NO_COLOR environment warning and a loader icon warning. |
| Production build       | Nitro reported Build complete. Bundle output totaled 10.3 MB, or 2.87 MB gzip. The two largest client chunks reported 380.20 kB and 221.64 kB before gzip.                  |
| Notification worker    | Local esbuild packaging succeeded. Existing notification browser regression invoked the mock dispatcher.                                                                    |
| Dependency audit       | npm audit exited 1 and reported 15 moderate package entries, with zero critical, high, low or informational package entries.                                                |

PostgreSQL catalog inspection on the fresh stack reported RLS enabled on all 23 public tables.
Among public and private SECURITY DEFINER functions, every function had a configured search path,
and only the intentional public registration-clinic lookup granted anonymous execution.

## Findings and remediation

| Finding ID | Severity | Affected component                         | Issue                                                                                                                  | Remediation                                                                                                                                                                                   | Verification evidence                                             | Status                                        |
| ---------- | -------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------- |
| DF-11-01   | Medium   | Supabase SSR transport                     | The previous transport retried writes after transport failure, logged request URLs and had no explicit fetch deadline. | Bounded the transport and retained the per-request Supabase SSR cookie adapter. Transport failures propagate to the operation or SDK handling the request.                                    | Request transport unit tests and auth browser suite               | Resolved                                      |
| DF-11-02   | Medium   | Browser security headers                   | The application lacked a document CSP and global browser protection headers.                                           | Added nonce-based script CSP, frame and MIME protections, referrer and permissions policies, and HTTPS HSTS. The policy permits private Storage previews from the configured Supabase origin. | SSR header regression and browser workflows                       | Resolved                                      |
| DF-11-03   | Medium   | Request body limits                        | The shared JSON helper used a declared length and an unrestricted body reader without a read deadline.                 | JSON and binary uploads share bounded, cancellable reads. JSON uses UTF-8 parsing and validates media type and content encoding.                                                              | Request-boundary tests, API status tests, upload regressions      | Resolved                                      |
| DF-11-04   | Medium   | Error disclosure                           | The default JSON error reflected the requested URL, and development errors could include internals.                    | Removed echoed URLs and stacks across Nitro API errors. Added correlation IDs, restricted validation detail and sanitized production SSR 5xx output.                                          | API JSON contract/browser status tests and source inspection      | Resolved                                      |
| DF-11-05   | Medium   | Distributed quotas                         | The existing scheduling and document maps counted requests per instance.                                               | Added atomic, per-user PostgreSQL quotas for designated scheduling writes, analytics, uploads and administrative document retries. Kept bounded instance-level read and concurrency controls. | Seven quota pgTAP assertions, API and worker regressions          | Resolved for designated operations            |
| DF-11-06   | Low      | Authentication SSR                         | Native auth forms omitted a POST fallback. Disabled pre-hydration fields already reduced URL exposure.                 | Added explicit POST to all six auth and invitation forms.                                                                                                                                     | SSR form assertion and login, recovery and invitation workflow    | Resolved                                      |
| DF-11-07   | Medium   | Transitive glob dependencies               | npm audit flagged minimatch 10.2.6 through readdir-glob, archiver and Nitro packaging.                                 | Applied a scoped override to patched minimatch 11.0.12 for readdir-glob. Its Minimatch constructor and supported Node version are compatible with the existing use.                           | npm dependency tree, production and SAM bundles, audit comparison | Resolved                                      |
| DF-11-08   | Medium   | Remaining Nuxt and UI toolchain advisories | npm audit reports five Nuxt and Nuxt UI package entries with moderate severity.                                        | Mitigations and compatibility limits recorded below.                                                                                                                                          | Final npm audit and installed package inspection                  | Open, owner accepted for Milestone 11 closure |
| DF-11-09   | Medium   | Hosted mock configuration                  | Hosted provider runtimes defaulted to mock behavior without explicit configuration.                                    | Require explicit hosted mock opt-in for Nuxt and explicit provider mode for hosted Edge invocations. Restrict cleartext Supabase URLs to loopback.                                            | Runtime and provider unit tests and local mock regression         | Resolved locally                              |

No critical or high-severity application finding was confirmed in this review. Reachability
classifications describe the examined repository and local configuration. Hosted system behavior
needs independent verification.

## Dependency advisories and reachability

The advisory IDs below are reported by npm audit. The package count includes affected dependency
chains, so several entries can point to the same advisory.

| Affected package and installed version                                                                         | Advisory IDs or upstream package                                                                                             | Severity                                               | Reachability and remediation                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| minimatch 10.2.6, readdir-glob 3.0.0, archiver 8.0.0, nitropack 2.14.0                                         | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4                                                                                     | Moderate                                               | Packaging and project glob operations. Patched the affected minimatch instance to 11.0.12. All four audit entries cleared.                                                                                                                      |
| Nuxt and @nuxt/nitro-server 3.21.11                                                                            | GHSA-vjh5-4x84-xrqp, GHSA-f3x9-2chm-73c8, GHSA-xfq5-w38q-pc2x, GHSA-hf59-9xwc-2g4p, GHSA-jjm6-p2m9-9w4x, GHSA-96x6-fvhx-49hg | Moderate and low advisories, moderate package severity | Authorization and browser headers are enforced in middleware and handlers. The app uses file-based pages and does not enable islands. The production SSR fallback removes raw error details. npm recommends Nuxt 4, outside the required stack. |
| @nuxt/schema and @nuxt/vite-builder 3.21.11                                                                    | GHSA-mjrq-cffv-q4qc, GHSA-648h-gw55-m2g7                                                                                     | Moderate                                               | Development server surface. Bind development to loopback and keep paid credentials out of mock development. Production uses the Nitro build. npm recommends Nuxt 4.                                                                             |
| @nuxt/ui 3.3.7                                                                                                 | GHSA-gj2h-2fpw-fhv9                                                                                                          | Moderate                                               | Auth uses native POST forms with disabled fields before hydration. The inspected app templates do not use UAuthForm or UForm for credentials. npm recommends UI 4, which needs a compatibility review.                                          |
| css-what 7.0.0, css-select 6.0.0, svgo 4.1.0, postcss-svgo 7.1.3, cssnano-preset-default 7.0.17, cssnano 7.1.9 | GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff                                                                | Moderate                                               | Updated SVGO's selector dependencies to css-select 7.0.0 and css-what 8.1.0. This cleared six package entries. An optimizer smoke check and the Nuxt production build passed.                                                                   |

npm audit and npm audit --omit=dev each exited 1 with five moderate package entries. They
cover the installed Nuxt package, three Nuxt internals and Nuxt UI. Several entries can reflect
the same advisory. These matches identify known weaknesses in the installed versions. Their
reachability depends on the application and runtime configuration. The published fixes reported
by npm require Nuxt 4 and Nuxt UI 4. The required Nuxt 3 release line has no published fix for
the remaining Nuxt findings. The previous scans recorded 15 moderate entries initially and 11
after the first compatible update. A Deno
audit of the resolved Edge lock found no known vulnerabilities. AWS SDK packages are included in
the npm audit, and the Lambda bundle and SAM template were checked locally. A vulnerability scan
records known advisories in its dependency scope.

On 2026-12-13, the owner approved closing Milestone 11 with these five moderate package entries
as a documented exception. DF-11-08 remains open in the dependency register. The exception
covers the identified findings on the recorded versions for this milestone.

## Storage, extraction and assistant limitations

Signed links authorize access for a short interval and can be used by anyone holding the link
during that interval. Signatures, archive restrictions and file size enforcement cover supported
formats. Comprehensive malware screening remains outside the demo. Extraction and chat mocks
exercise bounded inputs, structure checks, invalid citations, contradictory or missing values,
cross-clinic isolation, and deterministic abstention. A restricted context and validated citations
reduce risks from document instructions. Live provider behavior, hallucination rates and
comprehensive adversarial coverage remain unmeasured.

## Notification, RLS and deployment evidence

The authenticated PostgreSQL tests and PostgREST/Storage integration tests exercised clinic
boundaries, owned patient reads, membership restrictions, privileged worker RPC denial and
Storage denial. The browser workflows also exercised private links, competing claims, stale
leases, appointment conflicts, stale reminders, mock dispatch and Realtime authorization.
The authorization matrix and REST route details are in the [API inventory](api-security.md).

The dispatcher validates the recipient and checks current appointment revision before transport.
The Lambda repeats recipient and template authorization. Its SAM execution role restricts SES
to the sender identity and verified recipient allowlist and scopes log permissions. The worker
distinguishes ambiguous handoffs from retryable errors. Local mock acceptance remains separate
from observed SES acceptance and confirmed delivery. Live AWS, SES and hosted-provider checks
remain approval-gated under their original milestones.
