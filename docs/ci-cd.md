# Continuous integration

[Milestone 12 verification report](implementation-status.md#12--github-actions-cicd) records
local evidence and the approval-gated GitHub checks.

| Workflow                          | Trigger                                                                  | Jobs                                                               | Required credentials                                                    | Verification status                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [CI](../.github/workflows/ci.yml) | PR to `main`, push to `main`, manual dispatch once on the default branch | Application, security and workers. Supabase and browser workflows. | GitHub's read-only checkout token and disposable local test credentials | Both jobs passed in the [first hosted run](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49178602997). |

The two jobs run in parallel on standard x64 `ubuntu-24.04` runners. PR updates cancel superseded
runs in the same PR. Push and manual runs have separate concurrency groups. All code and
documentation changes trigger the checks. The job timeouts are 25 and 30 minutes. See
[runner availability](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)
and [manual dispatch requirements](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

## What runs

- **Application, security and workers** installs with `npm ci` and checks that the committed
  lock stays intact. `postinstall` runs `nuxt prepare`. The job checks formatting, ESLint,
  strict Nuxt types, Vitest and critical coverage, performs security scans, checks the three
  Deno entries and verifies a production Nuxt build. SAM validates and bundles the Node 24
  Lambda from the same root lockfile. There is one npm package. SAM runs its existing packaging
  install and uses the locally installed esbuild.
- **Supabase and browser workflows** installs the same locked CLI and the locked Playwright
  Chromium with Linux system libraries. Docker starts the required services against empty local
  storage. CLI startup applies committed migrations and the two configured fictional seeds.
  It waits for container health, then an Auth health probe confirms readiness. pgTAP verifies
  the actual PostgreSQL schema, tenant policies, Storage, vector, scheduling, jobs and analytics.
  Vitest integration checks authenticated PostgREST and Storage. Playwright launches and stops
  Nuxt, exercises patient and staff workflows including all three mock Edge workers, and runs
  axe and keyboard checks on representative views. The stack is discarded after the tests.
- The database type check generates in memory. It compares the snapshot after normalizing CRLF
  and trailing newlines while preserving substantive differences. The repository convention is
  the unformatted CLI snapshot. Prettier and ESLint exclude that generated file.
- Formatting covers Edge and AWS sources through the shared Prettier check. Deno lint and frozen
  type checking cover Edge-specific runtime imports. Vitest includes worker orchestration,
  validation, claiming, retry and sender adapter tests. There is no separate Lambda package or
  Deno-native test suite to install.

The Node version in [`.node-version`](../.node-version) matches the verified Windows version
and the Lambda runtime major. setup-node caches registry downloads keyed by the npm lockfile.
Deno 2.9.9 resolves the checked-in Edge lock. Gitleaks 8.30.1 and SAM 1.175.0 are pinned by
release and verified with SHA-256 on the runner. Actions use the immutable commits documented
beside each `uses` entry. See [checkout](https://github.com/actions/checkout/releases/tag/v7.0.0),
[setup-node](https://github.com/actions/setup-node/releases/tag/v7.1.0),
[upload-artifact](https://github.com/actions/upload-artifact/releases/tag/v7.0.0), and
[setup-deno](https://github.com/denoland/setup-deno/releases/tag/v2.0.5).

## Security gates and reports

The workflow uses `contents: read`, discards checkout credentials, and receives no provider
credentials, cloud identities or deployment tokens. Key values for the local stack are masked.
AI extraction, embeddings, chat and notifications use deterministic mocks. The browser and
integration tests guard the loopback target. The artifact step checks text for runtime credentials
and suppresses uploads if the check fails. Playwright captures traces on failure for the public
smoke test only. Authentication tests suppress screenshots. Other failure screenshots use
fictional records. Avoid sharing diagnostic output from runs done outside the disposable stack.
See [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use).

Gitleaks checks fetched Git history, source and public build assets, with values redacted.
Scan errors and matches fail the job. GitHub logs record redacted findings by rule and file.
The npm gate requires zero high or critical findings and surfaces the full audit report, including
moderate advisories. Review any changes to the five documented moderate package findings under
[DF-11-08](security-audit.md#dependency-advisories-and-reachability). Deno's audit gates the
resolved Edge graph. Registry errors fail the corresponding scan. Security regression coverage
also comes from request-boundary tests, pgTAP access checks, the sanitized error contract and
SAM lint. The accessibility evidence applies to the routes, states and widths exercised.

| Artifact name prefix  | Contents                                                                                                                                                     | Retention |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| `application-reports` | Unit JUnit XML, V8 text summary in job logs and HTML/JSON in the artifact, npm and Deno audit output, redacted scan summary, SAM validation and build output | 7 days    |
| `local-verification`  | pgTAP and type comparison output, integration and browser JUnit XML, Playwright HTML with axe results, permitted failed screenshots and public trace ZIP     | 7 days    |

Artifact names include the run ID and attempt. Checkout credentials, raw Supabase startup logs,
environment files, database dumps and compiled packages are excluded. Each run's Summary tab
reports actual step outcomes and available coverage percentages. A skipped check remains visible.

## Verify from Windows PowerShell

1. In VS Code, open the repository and inspect the branch and all new files. Expect one workflow
   with two jobs and no deployment commands. Check ignored files without opening the local
   environment in shared logs. Use actionlint 1.7.12 and Gitleaks 8.30.1 from their official releases.

   ```powershell
   git status --short --branch
   git diff --stat
   git diff --check
   git diff
   git ls-files --others --exclude-standard
   code .github/workflows/ci.yml
   git check-ignore .env supabase/functions/.env
   actionlint .github/workflows/ci.yml
   ```

   Expect exit 0 from actionlint and no whitespace errors. Confirm every new file listed by Git
   belongs to this milestone. In PowerShell, check `$LASTEXITCODE` after each native command.

2. Use a clean checkout with Node and Docker Desktop in Linux container mode. For uncommitted
   changes, create a disposable local worktree with `git worktree add --detach <fresh-path> HEAD`
   and overlay only the reviewed changed and new files. Leave `.env` and linked CLI state behind.
   Verify no listener uses the chosen port. Follow
   [the disposable Supabase setup](milestone-11-testing.md#set-up-a-disposable-verification-stack)
   from that checkout. The guide uses port 3182 instead of 3000 for Nuxt and a separate Docker
   project. Expect Supabase Auth, Postgres and Storage to become healthy.

   ```powershell
   node -v
   npm.cmd ci
   npm.cmd exec --no -- nuxt prepare
   npx.cmd --no-install playwright install chromium
   $env:DENTALFLOW_SUPABASE_WORKDIR = $qualityDir
   $env:NUXT_AI_MOCK_MODE = 'true'
   $env:PLAYWRIGHT_HTML_OPEN = 'never'
   npm.cmd run format:check
   npm.cmd run lint
   npm.cmd run typecheck
   npm.cmd run test
   npm.cmd run test:coverage
   npx.cmd --no-install supabase --workdir $qualityDir test db --local
   npm.cmd run db:types:check
   npm.cmd run test:integration
   npm.cmd run build
   npm.cmd run test:e2e -- --reporter=line,html,junit
   npm.cmd run test:e2e -- accessibility --workers=1
   npm.cmd audit --audit-level=high
   npm.cmd audit --omit=dev --audit-level=high
   ```

   Expect the strict build and regression suite to pass, the type snapshot to match, and axe to
   pass its selected checks. Open the reports with `Start-Process coverage/index.html` and
   `npx.cmd --no-install playwright show-report`. The critical line gate is 85%. The current
   moderate findings remain visible in the audit output. Read the tracker for measured counts.

3. Run the worker and secret checks with Deno 2.9.9, SAM CLI 1.175.0 and Gitleaks on PATH. Expect
   three Edge entries to typecheck, the Deno audit to exit 0, both SAM steps to succeed, and
   scans of history and browser assets to find zero matches. For uncommitted source use
   [the tracked-plus-untracked snapshot procedure](milestone-11-testing.md#automated-verification).

   ```powershell
   Push-Location supabase/functions
   deno lint
   deno check --frozen process-document/index.ts generate-embedding/index.ts dispatch-notifications/index.ts
   deno audit --frozen
   Pop-Location
   $env:Path = "$PWD/node_modules/.bin;$env:Path"
   $env:AWS_DEFAULT_REGION = 'us-east-1'
   $env:AWS_EC2_METADATA_DISABLED = 'true'
   $env:SAM_CLI_TELEMETRY = '0'
   Push-Location aws
   sam validate --lint
   sam build
   node --check .aws-sam/build/NotificationSender/index.js
   Pop-Location
   gitleaks git --redact=100 .
   gitleaks dir --redact=100 .output/public
   ```

4. When a schema change is intentional, generate against an isolated local database built from
   that change. Replace the snapshot only after the generator exits 0, then run the comparison.

   ```powershell
   $generated = npx.cmd --no-install supabase --workdir $qualityDir gen types typescript --local
   if ($LASTEXITCODE -ne 0) { throw 'Local type generation failed.' }
   [IO.File]::WriteAllText("$PWD/types/database.types.ts", ($generated -join "`n") + "`n")
   npm.cmd run db:types:check
   ```

   Stop the disposable project from the configured terminal when finished. The expected result
   is that its containers disappear and the ordinary local instance stays available.

   ```powershell
   npx.cmd --no-install supabase --workdir $qualityDir stop --no-backup
   Remove-Item -LiteralPath "$qualityDir/supabase/functions/.env"
   ```

## Verify on GitHub after approval

1. On GitHub, verify Settings → Actions permissions, existing installed apps and webhooks.
   Confirm separately in any connected hosting dashboard that Git pushes and PRs do not create
   deployments. Repository code review alone cannot confirm external Git integration settings.
   The repository's default branch is `milestone-03/authentication`. The Milestone 12
   verification protected `main` and used it explicitly as the PR base. Manual
   dispatch becomes available once CI is on the default branch, or after the owner approves an
   appropriate default-branch change. The workflow will first run when the test PR targeting
   `main` opens. A branch push by itself
   triggers no configured run until a PR exists. Confirm the PR includes the approved predecessor
   history if `main` still contains only the initial specification commit.
2. After commit and push approval, run the following on the existing milestone branch. If
   starting on the verified Milestone 11 commit without this branch, create it with
   `git switch -c milestone-12/github-actions-ci`. Expect the staged diff to contain only
   the Milestone 12 changes.

   ```powershell
   git switch milestone-12/github-actions-ci
   git status --short --branch
   git add -- .github/workflows/ci.yml .node-version README.md docs/ci-cd.md docs/deployment-preparation.md docs/implementation-status.md package.json scripts/verify-database-types.mjs supabase/functions/deno.lock supabase/functions/_shared/mock-ai.provider.ts supabase/functions/_shared/mock-notification.provider.ts tests/e2e/foundation.spec.ts
   git diff --cached --check
   git diff --cached --stat
   git diff --cached
   git commit -m "Verify DentalFlow AI with GitHub Actions"
   git push -u origin milestone-12/github-actions-ci
   ```

3. In GitHub → Pull requests → New pull request, choose base `main` and compare
   `milestone-12/github-actions-ci`, inspect the diff and open the PR. Open its **Checks** tab or
   GitHub → **Actions** → **CI** → the PR run. Expect both jobs to pass. Expand failed steps
   for command output. Download the named reports from the run summary. Extract the coverage
   HTML locally and open its index. Inspect the Playwright HTML and open any approved public
   trace with `npx.cmd --no-install playwright show-trace <trace.zip>`.
4. With approval for the failure exercise, branch from the verified CI branch and add a temporary
   public smoke failure by changing the foundation response assertion from 200 to 418. Open a
   draft PR to `main`. Expect the browser job and check to fail, a synthetic screenshot and
   public trace to upload, and merge to be prevented where required checks apply. Review the
   trace for credentials and verify the absence of a deployment. Revert the failure with
   `git revert <failure-commit>`, push the disposable branch, confirm a green rerun, then close
   the test PR. Never merge the deliberate failure.
5. In Settings → Branches or Rules → Rulesets, protect `main` where the plan and repository
   permit it. Require pull requests and these two exact job checks after their first completed
   run. Select GitHub Actions as the source if the UI offers it. Disable force pushes and
   deletion. Use zero mandatory external approvals for a solo-maintained repo. Verify the failed
   run disables merge. GitHub Free supports protected branches in public repositories. If
   unavailable for a private Free repo, use draft PRs and a manual green-check merge gate.
   See [protected branch availability](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
6. In the owner or organization settings, open Billing & licensing → Usage and filter for
   Actions. Compare charged minutes and storage to the run summary and download sizes. Record
   the run URL, commit SHA, job times, test counts, coverage and artifact availability in the
   tracker. Setting changes need owner approval.

## Estimated GitHub usage

| Quantity                              | Planning estimate                                                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application job                       | 4–8 runner minutes                                                                                                                                            |
| Local stack job                       | 6–12 runner minutes                                                                                                                                           |
| Parallel elapsed time                 | 6–12 minutes excluding queue time                                                                                                                             |
| Trigger volume and runner minutes     | 30 runs/month × 10–20 minutes = 300–600 runner minutes/month, before per-job rounding                                                                         |
| Artifacts                             | 5–20 MB compressed per run estimated, larger on browser failure. At 30 evenly spaced runs/month and seven-day retention, roughly 35–140 MB present at a time. |
| Potential private-repo compute charge | Approximately $1.80–$3.60 before the Free allowance at $0.006/minute. Expected incremental compute cost $0 if the owner has sufficient remaining allowance.   |

The first passing hosted run used 2m 27s for the application job and 4m 55s for the local stack
job. Its artifacts totaled 753,911 compressed bytes. The failure run's artifacts totaled
1,614,874 compressed bytes. These initial observations include runner setup and report upload.

GitHub's current billing reference lists $12/month of included compute and 500 MB storage on
Free. At the base Linux x64 rate this is equivalent to 2,000 minutes if used exclusively for
that runner. Standard runners on public repos are free. These estimates omit other repositories,
storage overages and billing changes. See [included usage](https://docs.github.com/en/billing/reference/product-usage-included),
[runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing), and
[standard runner availability](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).

## Troubleshooting

- For npm lock failures, use the checked-in Node version, resolve the intentional package change
  locally and review the regenerated lock. For Deno lock changes, run the Edge check locally
  without `--frozen` and audit the refreshed lock before committing it.
- For a Windows browser or database collision, choose fresh ports and a fresh Docker project.
  For CI startup failures, use the failed job's sanitized Docker status and reproduce using the
  local setup. View the startup log locally with care because the CLI can print disposable keys.
- For database drift, reproduce from empty local Docker storage before editing the snapshot.
  For Playwright failures, inspect the assertion, the corresponding screenshot where enabled,
  and the public trace where available. Keep authenticated traces in the local session.
- For an audit error, distinguish registry failures from reported findings. Review and resolve
  new findings before changing the gate. Never copy secret values into logs or PR discussion.
