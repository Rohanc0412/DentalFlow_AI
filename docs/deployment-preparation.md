# Deployment preparation

Cloud deployment is deferred to Milestone 14. The Milestone 12 PDF calls for a deployment gate
and separate preview and demo environments. This milestone documents those gates and uses local
build and runtime verification. The initial deployment and smoke tests require separate approval.

| Platform | Preparation                                                                          | Deployment               | Remaining prerequisites                                                                                                             |
| -------- | ------------------------------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Vercel   | Nuxt 3 production build, runtime config review and public asset scan                 | Deferred to Milestone 14 | Approved account and project, separate Preview and Production configuration, domain/origin review and hosted runtime checks         |
| Supabase | Local migration and seed replay, pgTAP, generated types and frozen Edge dependencies | Deferred to Milestone 14 | Dedicated preview and demo projects, backup, Auth and Storage configuration, worker secrets, supported extensions and hosted checks |
| AWS      | Local SAM validation and Lambda packaging with Node 24, mock sender tests            | Deferred to Milestone 14 | Approved account and region, scoped credentials, SES identities, hosted dispatcher setup and separately approved send               |

## Application and runtime settings

Use Vercel's Nuxt preset with Node 24, the repository root, `npm ci` and `npm run build`.
The standard local build produces Nitro's Node output. Use Vercel's Nuxt/Nitro detection in the
future project and verify the generated provider build during hosted verification. The Windows
paths, Docker commands, generated fixture passwords and loopback addresses in the testing
guides are local tooling. Only the Supabase project URL and publishable key belong in browser
configuration. The browser subscribes through Nitro. Test streaming duration, reconnects and
tenant isolation on the chosen function plan. Check multipart upload limits against the
application's upload limit and verify signed-link behavior and request timeouts. Configure
exact HTTPS Auth redirects, origin policies and secure cookies per environment. Check function
limits before selecting a plan. See [Nuxt on Vercel](https://nuxt.com/deploy/vercel) and
[Vercel function limits](https://vercel.com/docs/functions/limitations).

| Scope                 | Future configuration                                                                                                                                                                                                             | Purpose                                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nuxt public           | `NUXT_PUBLIC_SUPABASE_URL`, `NUXT_PUBLIC_SUPABASE_KEY`                                                                                                                                                                           | HTTPS project origin and publishable key for the matching environment                                                                              |
| Nuxt private          | `NUXT_DOCUMENT_STORAGE_SECRET`, `NUXT_KNOWLEDGE_WORKER_SECRET`                                                                                                                                                                   | Trusted private Storage operations and authorized knowledge job calls                                                                              |
| Nuxt private          | `NUXT_AI_MOCK_MODE`, `NUXT_ALLOW_HOSTED_AI_MOCKS`, and if approved `NUXT_OPENAI_API_KEY`, `NUXT_ANTHROPIC_API_KEY`                                                                                                               | Explicit provider mode and optional provider credentials                                                                                           |
| Nuxt private          | `NUXT_ASSISTANT_*`, `NUXT_DOCUMENT_LINK_SECONDS`                                                                                                                                                                                 | Model selection, quotas and signed-link duration. See [the template](../.env.example) for defaults.                                                |
| Supabase Edge secrets | `DOCUMENT_WORKER_SECRET`, `KNOWLEDGE_WORKER_SECRET`, `NOTIFICATION_WORKER_SECRET`, explicit `AI_MOCK_MODE` and `NOTIFICATION_PROVIDER`                                                                                           | Authenticate worker entry points and select providers deliberately.                                                                                |
| Supabase Edge secrets | If approved, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `AWS_NOTIFICATION_REGION`, `AWS_NOTIFICATION_ACCESS_KEY_ID`, `AWS_NOTIFICATION_SECRET_ACCESS_KEY`, `AWS_NOTIFICATION_FUNCTION` and optional `AWS_NOTIFICATION_SESSION_TOKEN` | Approved live AI providers or scoped access to invoke the notification Lambda. Consult the worker guides for model, budget and recipient settings. |
| AWS stack and Lambda  | SAM `SenderEmail`, `RecipientAllowlist`, `PortalOrigin`, retention and budget settings                                                                                                                                           | The stack maps the sender, allowlist and portal origin to `NOTIFICATION_FROM`, `NOTIFICATION_RECIPIENTS` and `NOTIFICATION_PORTAL_ORIGIN`.         |

Keep provider credentials in the platform's private environment or secret store. Use distinct
credentials, project URLs and redirect allowlists for preview and hosted demo. Leave preview
disabled until it has an isolated backend. A future Supabase operator needs authenticated CLI
access and the dedicated project reference; future Vercel CLI automation, if approved, would need
a scoped deployment token; AWS operators use a scoped deployment session. None of these
operator credentials are part of routine CI. See [Edge secret storage](https://supabase.com/docs/guides/functions/secrets).

## Sequence for Milestone 14 after approval

1. Select a commit with required CI checks passing. Confirm which projects and account/region
   receive updates, review backups, limits and budgets, and keep automatic deployments disabled
   until the owner approves the release plan.
2. In an authorized environment, confirm the dedicated Supabase project reference with the owner,
   then review migrations and apply with the approved CLI sequence
   (`supabase link --project-ref <approved-ref>`, `supabase db push --dry-run`, `supabase db push`).
   Never run a hosted reset. Verify the PostgreSQL and pgvector versions and the RLS, private
   buckets and Realtime contracts. Use a separate reviewed initialization for controlled fictional
   accounts and published policies. Keep local seeded passwords, time-relative fixtures and
   local inbox config out of the hosted demo. See
   [Supabase migration procedures](https://supabase.com/docs/guides/local-development/database-migrations).
3. Configure Auth and the hosted worker secrets using the private stores. If approved, deploy
   `process-document`, `generate-embedding` and `dispatch-notifications` with the Supabase CLI
   against the confirmed project. Preserve each worker's own request authentication and verify
   denial paths and timeouts. Enable Supabase Cron only once the endpoint, private credentials,
   quotas and mock dispatch have passed smoke checks.
4. Configure the isolated Vercel project using the Nuxt settings above. Deploy only the tested
   commit. Validate HTTPS pages and Nitro API origin checks. With controlled synthetic accounts,
   exercise sign-in, booking conflicts, intake versioning, private upload/download and review,
   cited assistant replies, Realtime, analytics and cross-clinic denial. Confirm the fictional
   use notice, rate limits and private config isolation in browser developer tools.
5. With separate AWS approval, validate/package the existing SAM template and supply the verified
   sender, recipients and portal origin. See the [notification sandbox guide](notifications.md#separate-aws-sandbox-verification-after-explicit-approval).
   Review the SES identity and recipient restrictions, the scoped invoker, Lambda limits and
   short log retention. Supabase Cron schedules the dispatcher. The current SAM template has
   no EventBridge schedule. Start with mock dispatch, then run a single approved sandbox send
   and record SES acceptance and inbox receipt separately. See [SES sandbox limits](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html).

## Recovery, cleanup and cost review

If a release fails, disable dispatch and provider traffic before recovery. Restore the last
known-good application deployment after confirming it still supports the current schema. Prefer
a forward corrective database migration. Review a verified backup and recovery plan with the
owner before a restore, since restoration can discard later writes. Record pending or uncertain
notification jobs before recovery so retries do not send duplicate mail.

For an approved teardown, disable scheduled work, revoke worker and Lambda invoker credentials,
and remove preview bindings. Confirm the AWS account and stack, preserve approved diagnostics and
remove the stack and unused identities or log groups as authorized. Export required demo records
before deleting approved test projects and unused Vercel deployments. Review Vercel build time,
function durations and data transfer, Supabase compute, database/Storage size, backups and
network, and AWS Lambda, SES and CloudWatch usage. Review live AI token budgets separately.
