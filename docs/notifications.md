# Fictional notification outbox

Booking commits the appointment, audit event, required outbox jobs and its patient's in-app
confirmation in one PostgreSQL transaction. Rescheduling and cancelling update the appointment and
invalidate unstarted reminders in the same transaction. The worker sends asynchronously after
commit. Provider rejections and timeouts leave the appointment committed.

## Events and scheduling

| Event                     | Job schedule                                                                                      | Patient inbox         |
| ------------------------- | ------------------------------------------------------------------------------------------------- | --------------------- |
| Booking confirmation      | Immediately after booking                                                                         | At booking            |
| Rescheduling confirmation | Immediately after a changed start time                                                            | At rescheduling       |
| Cancellation confirmation | Immediately after cancellation                                                                    | At cancellation       |
| Appointment reminder      | 24 hours before the visit, when booked or moved more than 24 hours ahead                          | When due and eligible |
| Intake reminder           | 48 hours before the visit, when booked or moved more than 48 hours ahead and intake is incomplete | When due and eligible |

The offsets are elapsed UTC hours. Templates display the instant in the clinic's IANA timezone.
At dispatch, reminders require a future scheduled or confirmed appointment with the same revision
and start time. Intake reminders also require a missing, draft or changes-requested intake.
Appointment events superseded before dispatch are cancelled at the send eligibility check. The
patient's in-app history records completed booking operations immediately. The five-minute
Supabase Cron interval determines ordinary pickup latency, plus any backlog and provider retry
time. The demo uses one recurring Cron job.

## Job processing and recovery

- The unique key combines the appointment ID, notification revision and event type. Repeating
  a cancellation or the current reschedule leaves the revision unchanged. An overlapping repeat
  booking returns 409 without adding jobs. A legitimately new booking or schedule change creates
  a new event. The inbox uses the same event key.
- PostgreSQL claims at most three jobs per Edge execution using `FOR UPDATE SKIP LOCKED`. A
  processing lease lasts 90 seconds. A fresh claim has a new UUID and an incremented attempt.
  Once the worker has the appointment lock and has revalidated eligibility, it durably marks
  the send started before attempting the external call.
- An expired pre-send claim can be recovered within its attempt limit. An expired claim after
  the send boundary becomes `uncertain`. Settlement requires the current, unexpired claim.
  A cancellation committed before the send boundary suppresses the reminder. A provider
  request already authorized at that boundary can still complete, including during a concurrent
  cancellation. PostgreSQL cannot revoke an external request in flight.
- A definitive throttle or Lambda concurrency rejection schedules backoff starting at 60
  seconds, doubling for each later attempt and capped at 30 minutes. The default cap is three
  attempts per job and the database permits a trusted operator to configure between one and six
  for a job. Permanent recipient, payload and identity rejections go to `failed`. Network
  timeouts, ambiguous service responses and uncertain settlement never trigger automatic
  resends. Inspect sanitized logs and the authorized inbox before considering operator
  reconciliation. No manual retry endpoint is exposed.
- The database prevents duplicate creation for a committed event. Workers can process eligible
  jobs more than once within the retry rules. Duplicate prevention for external email is
  best-effort. SES acceptance records `accepted_at` and `provider_message_id` and leaves
  `delivered_at` empty. This milestone has no automatic delivery confirmation integration.

The Edge Function owns claims, recovery and recipient derivation. It requires its own worker secret.
In live mode it invokes one IAM-authorized Lambda synchronously per job. Lambda uses Node.js 24,
validates the recipient and template parameters, and sends through SESv2 with SDK retries disabled.
Lambda has no Supabase credential. The templates accept appointment time and clinic metadata and
render fixed subjects and patient portal links. Both formats carry the fictional-use notice and
omit medical details, service descriptions, document contents and access tokens.

## Free local verification in PowerShell, VS Code, Studio and the browser

1. Open the repo in VS Code and start Docker Desktop. Run `npm ci`, then `npx supabase start`.
   If reusing a development database, verify the loopback target with
   `npx supabase db push --local --dry-run`, then apply pending migrations with
   `npx supabase db push --local`. Configure the local Supabase URL and publishable key in the
   ignored root `.env` as in the README. Start the portal with `npm run dev`. Windows
   PowerShell users can use the `.cmd` launchers when necessary.
2. Generate a dedicated secret locally and add it to the ignored `.env.worker` file in VS Code.
   Keep any extraction and assistant worker settings already in that file. The example below
   generates the value without writing it to terminal output.

   ```powershell
   $notificationBytes = New-Object byte[] 32
   $notificationRng = [Security.Cryptography.RandomNumberGenerator]::Create()
   $notificationRng.GetBytes($notificationBytes)
   $notificationRng.Dispose()
   $notificationSecret = [BitConverter]::ToString($notificationBytes).Replace('-', '')
   if (!(Test-Path .env.worker)) { New-Item -ItemType File .env.worker | Out-Null }
   if (!(Select-String -Quiet -Path .env.worker -Pattern '^NOTIFICATION_WORKER_SECRET=')) {
     Add-Content .env.worker "NOTIFICATION_WORKER_SECRET=$notificationSecret"
   }
   git check-ignore .env .env.worker
   ```

   Add or update these settings in `.env.worker` exactly once. Keep AWS credentials out of this
   local mock file.

   ```dotenv
   NOTIFICATION_PROVIDER=mock
   NOTIFICATION_MOCK_RECIPIENTS=patient.a@example.invalid,patient.b@example.invalid
   NOTIFICATION_MOCK_OUTCOME=accepted
   NOTIFICATION_BATCH_SIZE=3
   ```

   Start `npx supabase functions serve --env-file .env.worker` in a separate terminal. Expect
   `/functions/v1/dispatch-notifications` on your local API URL.

3. Open `http://127.0.0.1:3000/login`. Use `patient.a@example.invalid` for Harbor or
   `patient.b@example.invalid` for Mesa. The password is `LocalDemo!` followed immediately by
   `20000000-0000-4000-8000-000000000001` for Harbor or the corresponding ID ending in
   `000004` for Mesa. Use [the appointment guide](appointments.md) to select or add an
   available future slot in the fictional clinic. Choose a date more than 48 hours away to see
   both reminder jobs. Submit a booking and open **Notifications** from `/patient/dashboard`.
   The route is `/patient/notifications?clinic=<clinic-id>`. Expect an unread booking
   confirmation. The link opens `/patient/appointments?clinic=<clinic-id>`. Intake reminders
   open `/patient/intake?clinic=<clinic-id>`.
4. Open local Supabase Studio at `http://127.0.0.1:54323` and use the read-only queries below.
   Expect one pending confirmation and two future reminder jobs. In a separate PowerShell
   terminal, dispatch the pending job using the local URL and the dedicated secret.

   ```powershell
   $notificationSetting = Select-String -Path .env.worker -Pattern '^NOTIFICATION_WORKER_SECRET=(.+)$'
   $notificationHeader = @{ 'x-notification-worker-secret' = $notificationSetting.Matches[0].Groups[1].Value }
   $notificationUrl = 'http://127.0.0.1:54321/functions/v1/dispatch-notifications'
   Invoke-RestMethod -Uri $notificationUrl -Method Post -Headers $notificationHeader `
     -ContentType 'application/json' -Body '{}'
   ```

   Expect provider `mock`, one accepted job on an otherwise empty queue and zero attempts for
   future reminders. Studio shows an accepted timestamp and a `mock-` message ID. The inbox
   already exists and the mock sends no email. Repeat the invocation. Expect zero further
   claims for the accepted job and future reminders.

5. Use **Mark as read**, then revisit the dashboard. The unread count should drop. Reschedule
   the visit and examine Studio. Expect one rescheduling confirmation, new reminder timestamps
   and cancelled old reminders. Repeating the same reschedule should leave the job count
   unchanged. Cancel the visit twice and expect one cancellation event, with both current
   reminders cancelled. Verify the rescheduling and cancellation items are unread, then use
   **Mark all as read** and expect a zero count.
6. To exercise mock temporary, permanent and ambiguous failures, create a new synthetic booking
   for each mode. Change `NOTIFICATION_MOCK_OUTCOME` in the ignored file and restart the
   function server before dispatch. `temporary` produces a pending job with `next_attempt_at`
   about 60 seconds in the future after its first attempt. An immediate repeat should leave it
   alone. Restore `accepted`, restart the worker, and invoke after the due timestamp to see
   acceptance on attempt two. Repeating `temporary` at its due times reaches `failed` on
   attempt three. `permanent` fails in one attempt. `timeout` records `uncertain` in one
   attempt and a subsequent dispatch leaves it untouched. The inbox and appointment remain
   available for all four outcomes. Restore `accepted` after testing.
7. Use another private browser session to verify Mesa cannot open the Harbor inbox or mark one
   of its notifications as read. The protected API returns 401 for an anonymous valid request,
   403 for an unrelated clinic and 404 for a notification outside the caller's own inbox.
   Staff use the existing appointment and intake pages. Milestone 09 exposes no staff job API,
   staff inbox or delivery analytics surface. Inspect jobs in local Studio as the DB operator.
8. For automated verification, run format, lint, typecheck, unit and build scripts plus
   `npx supabase test db --local`. For the full Chromium regression set
   `NOTIFICATION_WORKER_SECRET` in the Playwright process without printing it, like the
   extraction worker secret. Leave the Edge mock mode set to `accepted`. Make sure port 3000
   is free or use `DENTALFLOW_E2E_PORT` and configure the disposable local Auth site URL to
   match it. Run `npm run test:e2e -- --workers=1`.

Read-only Studio inspection queries for the synthetic local stack:

```sql
select id, appointment_id, event_type, appointment_revision, status, scheduled_at, next_attempt_at,
  attempts, max_attempts, lease_expires_at, accepted_at, delivered_at, processed_at, last_error,
  provider_message_id, idempotency_key
from public.notification_jobs
order by created_at desc, id
limit 25;

select appointment_id, event_type, (read_at is not null) as read, created_at
from public.notifications order by created_at desc limit 25;

select jobid, jobname, schedule, active
from cron.job where jobname = 'dispatch-notifications';
```

| Patient API                                      | Behavior                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------- |
| `GET /api/notifications?clinicId=…`              | Latest 30 owned items and total unread count                              |
| `GET /api/notifications/unread-count?clinicId=…` | Exact unread count in the selected clinic                                 |
| `PATCH /api/notifications/:id/read`              | Marks one owned notification as read with JSON `clinicId`                 |
| `POST /api/notifications/read-all`               | Marks all owned notifications in the selected clinic with JSON `clinicId` |

## Local Lambda build

Install [the AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html).
From the repo root, install the locked dependencies with `npm ci`. Close any app dev server in
the checkout before building on Windows so npm can update native dependencies, or use a clean
checkout for packaging. Run the following from `aws/`. This compiles the TypeScript entry
point and shared validation contract into a Lambda bundle with esbuild.

```powershell
$env:SAM_CLI_TELEMETRY = '0'
$env:AWS_DEFAULT_REGION = 'us-east-1'
$env:Path = (Resolve-Path '../node_modules/.bin').Path + ';' + $env:Path
sam validate --lint
sam build
```

The output is under `.aws-sam/build`. The non-secret checked-in `samconfig.toml` builds in
source so SAM does not copy ignored developer environment files to its scratch directory.

## Separate AWS sandbox verification after explicit approval

1. Install [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html).
   Sign in with a named IAM Identity Center profile using `aws configure sso --profile
dentalflow-demo` and `aws sso login --profile dentalflow-demo`. Select the approved account
   and `us-east-1`, then run `aws sts get-caller-identity --profile dentalflow-demo`. Keep account
   details and credentials local. Verify the dedicated hosted Supabase project before pushing any
   schema.
2. In the SES console for that Region, open **Verified identities**. Verify one exact controlled
   sender address and the approved inbox address. Check the **Account dashboard** for sandbox
   status and quota. Sandbox limits are 200 recipient sends per rolling 24 hours and one
   recipient per second. Sandbox requires verified recipients or the AWS mailbox simulator.
   Production access removes the sandbox recipient verification rule, while the demo's Lambda
   and IAM allowlists remain in effect. This procedure stays in the sandbox.
   [AWS SES sandbox and limits](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html).
3. Present the approved region, resources, delivery volumes and budget assumptions below before
   deploying. From `aws/`, run `sam validate --lint` and `sam build`. After approval run
   `sam deploy --guided --region us-east-1 --profile dentalflow-demo --capabilities CAPABILITY_IAM`.
   Use stack name `dentalflow-notification-demo`, a verified sender, lowercase verified recipients
   and the fictional portal HTTPS origin. Review the change set before confirming. Decline
   writing real parameter values into the checked-in SAM config. Use an ignored local config
   or enter parameter values at deploy time. SAM may provision its regional artifact bucket.
4. Inspect the CloudFormation outputs and IAM policies. Confirm the dispatcher IAM principal can
   invoke only the named Lambda and the Lambda role can send from only the selected SES identity
   to allowed recipients. Prefer short-lived scoped invoker credentials when available. If
   using a key on the dedicated SAM IAM user, create it only for the approved smoke test, store it
   in Supabase Edge Function secrets, and delete it after testing. Set
   `AWS_NOTIFICATION_REGION`, `AWS_NOTIFICATION_FUNCTION`,
   `AWS_NOTIFICATION_ACCESS_KEY_ID`, `AWS_NOTIFICATION_SECRET_ACCESS_KEY` and, for temporary
   credentials, `AWS_NOTIFICATION_SESSION_TOKEN`. Set a separate
   `NOTIFICATION_WORKER_SECRET` and opt in with `NOTIFICATION_PROVIDER=ses`. Deploy only the
   authorized `dispatch-notifications` function after the dedicated project's schema migration.
5. In the Lambda console, use a test invocation with `{}`. Expect `failed/invalid_payload`
   and zero sends. For the approved send, bind a synthetic demo account to the verified inbox
   and create one fictional appointment. Trigger the hosted Edge Function once using the
   protected POST from the local instructions with the hosted URL and dedicated secret. Inspect
   the job's accepted state and SES message ID independently from the recipient inbox. Confirm
   receipt manually and record the time separately. In CloudWatch, open the SAM output log
   group and inspect the Lambda invocation ID, duration, event type, job ID and outcome. Do not
   capture the recipient, credentials or bodies in evidence.
6. Cron is disabled after migration. For a specifically approved scheduling check, enter the
   hosted HTTPS project origin and matching worker secret in Supabase Vault as
   `notification_dispatch_url` and `notification_dispatch_secret` via the secret editor.
   Enable the job for one scheduled run, inspect `cron.job_run_details`, the Edge summary and
   resulting job, then disable it. An empty queue generates only the Edge invocation, so plan
   an additional approved recipient operation if the test must exercise both services on schedule.

   ```sql
   select cron.alter_job(jobid, active := true)
   from cron.job where jobname = 'dispatch-notifications';

   select status, start_time, end_time from cron.job_run_details
   where jobid = (select jobid from cron.job where jobname = 'dispatch-notifications')
   order by start_time desc limit 5;

   select cron.alter_job(jobid, active := false)
   from cron.job where jobname = 'dispatch-notifications';
   ```

7. Disable Cron first. Remove or rotate its Vault token and dispatcher secrets. Delete the test
   IAM key before running `sam delete --stack-name dentalflow-notification-demo --region us-east-1
--profile dentalflow-demo`. Expect deletion of the Lambda, IAM user and role, and log group.
   Check whether the regional SAM artifact bucket is shared before removing the test build
   objects. Remove the SES identities only if created solely for this demo. Confirm cleanup in
   CloudFormation, Lambda, IAM, SES and CloudWatch, then review the Billing console.

### Cost assumptions

One approved manual smoke test can use one rejected Lambda invocation and one actual SES send.
One 30-day month of five-minute Supabase Cron has 8,640 Edge triggers. With 100 eligible emails,
20 safe retries and no other live work, there are about 120 AWS Lambda invocations, at most 120
charged SES sends budgeted for the scenario, and roughly 2 MB of CloudWatch log ingestion. Using
128 MB and a 0.5-second mean duration gives an estimated 7.5 GB-seconds. At list rates and with
no free usage assumed, the example is about **USD 0.02–0.03 per month** before tax and artifact
storage. This uses SES à la carte USD 0.10 or Essentials USD 0.16 per 1,000 recipients,
Lambda request and first-tier x86 rates, and CloudWatch Standard ingestion near USD 0.50 per GB.
Actual plan, retry rate, free-tier eligibility, storage and usage depend on the account. These
are planning assumptions and no AWS metrics or costs have been measured.
[SES pricing](https://aws.amazon.com/ses/pricing/),
[Lambda pricing](https://aws.amazon.com/lambda/pricing/),
[CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/).

Use **Billing and Cost Management → Budgets → Create budget** to set a small monthly budget and
email thresholds. Budget alerts report spending after observation and do not cap it. This stack
uses no EventBridge Scheduler because the specification schedules Supabase Cron.
[AWS Budgets documentation](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).
