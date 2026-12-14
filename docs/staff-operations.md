# Staff operations and analytics

DentalFlow AI uses fictional clinics and synthetic information. The staff portal is for
administrative demonstration. Do not use it in clinical care.

## Staff and administrator routes

The sidebar keeps the clinic selection in navigation links and collapses into a menu on mobile.
Staff and administrators share the operations pages below. The `/admin` routes require the clinic
administrator role. Existing appointment status updates, scheduling settings, intake review,
document review, and knowledge management retain their existing permission checks.

| Staff route                               | Use                                                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `/staff/dashboard`                        | Clinic-local daily counts, today's appointment cards, high-priority work, and a seven-day appointment trend |
| `/staff/appointments`                     | Appointment calendar/list, booking, status changes, and existing availability settings                      |
| `/staff/patients`, `/staff/patients/<id>` | Paginated patient search and patient-scoped appointment, intake, document and task records                  |
| `/staff/intake`, `/staff/intake/<id>`     | Existing authorized review queue and intake detail                                                          |
| `/staff/documents`                        | Private document processing and extraction review, with filters and deep links                              |
| `/staff/work-queue`, `/staff/tasks`       | Active work across workflows and the complete task history                                                  |
| `/staff/knowledge`                        | Existing policy knowledge management                                                                        |
| `/staff/notifications`                    | Authorized failed and uncertain notification jobs with associated appointments                              |
| `/staff/analytics`                        | Date-filtered operational analytics                                                                         |
| `/admin/activity`                         | Administrator-only, paginated audit activity with an exact event-key filter                                 |
| `/admin/dashboard#clinic-settings`        | Existing clinic invitation form                                                                             |

## Tasks and work queue

- A booked appointment with incomplete intake creates one normal-priority task. Its due time tracks
  the appointment. Intake submission closes the incomplete task and the existing intake workflow
  creates the review task. A correction request opens a separate high-priority follow-up for that
  version. A new submission closes that follow-up.
- A successful extraction uses the existing review task and assigns it high priority. Only the
  source workflow can close intake and extraction review tasks. An exhausted or permanent document
  job failure creates one high-priority investigation task keyed by the job. Successful processing
  closes earlier active failure tasks for that document. Deleting a document closes its active
  failure tasks. Failure and uncertainty in the notification outbox also create one investigation
  task per job. The notification screen exposes safe outcome metadata to staff.
- A patient can request staff assistance from the clinic assistant. Concurrent repeats leave one
  active task per patient. The request carries no message or conversation content.
- Staff and administrators can assign tasks to confirmed staff or administrators in the same clinic.
  A task can move from open to in progress to completed. Manual and investigation tasks can also
  be cancelled. Investigations reflect administrative follow-up and do not change the source job
  status. Task edits validate the prior revision under a row lock and return HTTP 409 for stale
  writes or unavailable transitions. Task mutations write metadata-only audit events.
- The queue reads the existing tasks table and applies clinic, active status, priority, category,
  assignee and due filters in PostgreSQL. The broader task list includes completed and cancelled
  work. Both use stable sorting and 20-record pages. The underlying intake, extraction and
  notification details remain in their original workflows.

## Analytics definitions

All range endpoints use inclusive clinic-local dates and PostgreSQL converts the selected days to
a half-open interval from the start day's midnight to midnight after the end day. Presets are
Today, Last 7 days, Last 30 days and Current month to date. Custom ranges are capped at 93 days.
Overview always reports the current local day for appointment metrics and current clinic-wide
workload for queues and processing metrics. Counts of zero represent empty populations.
Unavailable rates or times have no eligible denominator or observed timing samples.

| Section              | Population and calculations                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Appointments         | Cohort by scheduled start, with optional provider, service and status filters. Volume counts distinct appointments. Completion and cancellation rates use elapsed visits with final states completed, cancelled or no-show. No-show rate uses elapsed completed plus no-show visits. The date series includes zero-appointment days.                                                                                                                                                                                                                 |
| Provider utilization | Clip provider availability to the range and union overlapping windows. Union the overlapping scheduled, confirmed, checked-in and completed booking windows per provider. Divide the overlap between the booking union and available union by the available minutes. Provider, service and status selections affect the booked minutes. Provider selection also scopes available minutes.                                                                                                                                                            |
| Intake               | Cohort by creation date of the first form version per appointment. Report the latest version's state and timing. Submission rate is latest forms with a submission timestamp divided by unique forms. Mean review time uses valid latest-version submission-to-review intervals.                                                                                                                                                                                                                                                                     |
| Documents            | Unique ready uploads use document creation time, with current processing states. Jobs use their own creation time and are counted once per job. Retries count jobs with more than one attempt. Success rate is succeeded divided by succeeded plus failed jobs. New jobs with both timestamps report elapsed time from first observed claim to terminal outcome, including retry waiting. Legacy jobs without both timestamps contribute no duration.                                                                                                |
| Extraction           | Cohort by extraction-result creation time. Approval rate is approved divided by approved plus rejected. Approved results with changes compare the saved correction to the original. Staff decisions describe workflow outcomes. Timing uses stored processing duration and valid terminal review timestamps. Provider call counts and fallback share use observed usage reservations within the range, including failed provider calls. Mock results are shown separately. Estimated live cost sums existing provider estimates in micro US dollars. |
| Assistant            | Cohort by recorded chat reservations. Request outcomes include abstention and unavailable outcomes. Responses with citations count recorded citations that passed the response workflow. Retrieval times use recorded vector and keyword durations. Generation latency and fallback counts operate on individually recorded live attempts. Recorded live token and cost values contribute to sums. Published knowledge counts are current snapshots.                                                                                                 |
| Notifications        | Cohort by outbox creation time. Each job counts once regardless of attempts. The acceptance numerator is jobs with an acceptance timestamp and the denominator adds permanent failures and uncertain sends. Pending and cancelled jobs are outside the denominator. Mock IDs use the `mock-` prefix. Confirmed delivery uses `delivered_at`. Elapsed terminal time starts at the later of creation and scheduled time and excludes cancelled jobs.                                                                                                   |
| Tasks                | Cohort by task creation time. Active means open or in progress. Overdue means active with a due time strictly before now. Completion timing includes observed creation-to-completion intervals. Workload breakdowns use current status and assignee, with current active counts grouped by priority, category and assignee.                                                                                                                                                                                                                          |

Chart.js 4 renders the appointment trend and count breakdowns. Each chart has a text alternative
with the same data. Provider, service and assignee breakdowns show up to 25 groups, ordered in SQL
by count when selecting the groups. All amounts are recorded local fixture data unless the clinic
has separately authorized live provider use. Approval, agreement and citation counts do not
constitute independent accuracy or quality evaluation.
[Chart.js canvas accessibility guidance](https://www.chartjs.org/docs/latest/general/accessibility.html).

## API and live updates

Protected requests use the clinic membership on the confirmed session, then authenticated
Supabase access. The SQL aggregate and notification-failure functions recheck staff membership
before reading every explicitly scoped dataset. Responses exclude raw prompts, document contents,
email addresses, worker errors, and provider message IDs. Audit is administrator-only.

| Request                                                                            | Result                                                                    |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `GET /api/staff/dashboard`, `GET /api/staff/work-queue`                            | Current overview and daily schedule, or active work items                 |
| `GET /api/staff/patients`, `GET /api/staff/patients/:id`                           | Patient search and a paginated record panel selected by `panel`           |
| `GET /api/tasks`, `POST /api/tasks`, `GET /api/tasks/:id`, `PATCH /api/tasks/:id`  | Task list, creation, detail and transactional update including assignment |
| `GET /api/tasks/assignees`                                                         | Same-clinic assignees eligible for tasks                                  |
| `GET /api/analytics/{overview,appointments,intake,automation,notifications,tasks}` | Clinic-local aggregate values                                             |
| `GET /api/staff/notification-failures`, `GET /api/audit-logs`                      | Authorized operational notification metadata and audit activity           |
| `POST /api/assistant/assistance`                                                   | Patient request to their own clinic                                       |
| `GET /api/appointments/realtime?scope=operations&clinicId=<id>`                    | Private, authorized refresh signals                                       |

Appointment, intake, document, extraction, task and notification changes trigger a private
operations broadcast. The broadcast body contains an empty object. The dashboard and task pages
refresh authorized data through the existing server-sent events relay, debounce bursts, reconnect
with fresh authorization, and close the subscription on navigation. The detailed analytics page
fetches the selected section when filters change and offers a refresh control. There is no
cross-tenant cache. The milestone specification does not require CSV export.

## Independent local walkthrough

1. Open the repository in VS Code, then open a PowerShell terminal. Run `npm ci`, `npx supabase start`
   and `npx supabase migration up --local`. Use `npm.cmd` and `npx.cmd` if PowerShell blocks the
   script shims. Verify the output names the loopback development stack. The standard local
   database and Studio use ports 54322 and 54323. Leave any existing local data in place.
2. To add optional synthetic overview data to the regular local demo, verify
   `docker ps --filter name=supabase_db_dentalflow-ai --format "{{.Names}}"` lists the exact
   `supabase_db_dentalflow-ai` container. Run the following. Expect one additional current-day
   appointment per clinic, yesterday's three Harbor outcomes, mock notification outcomes, and a
   completed and overdue Harbor task. Running the script again on the same stack does not
   duplicate rows. Use the base seeds on a fresh disposable database for the regression suite.

   ```powershell
   Get-Content -Raw supabase/seed-operations.sql |
     docker exec -i supabase_db_dentalflow-ai psql -X -U postgres -v ON_ERROR_STOP=1
   ```

3. Run `npm run dev`, then open <http://127.0.0.1:3000/login>. The synthetic accounts are
   `staff.a@example.invalid`, `admin.a@example.invalid`, `staff.b@example.invalid`,
   `admin.b@example.invalid`, and the patients `patient.a@example.invalid` and
   `patient.b@example.invalid`. See the local passwords in
   [the authentication setup](authentication.md#run-locally) or the numbered
   identities in [the synthetic seed](../supabase/seed.sql). Use separate browser profiles for
   separate users.
4. As Harbor staff, open `/staff/dashboard`. Compare today's appointment, completed and status
   cards with the schedule and the SQL below. Open a visit and go to the existing appointment
   detail or patient document panel. For a confirmed appointment, test **Check in**. Expect the
   existing appointment workflow to change the status and the dashboard to reflect the update.
5. Open `/staff/patients`, search **Demo Patient A**, then open the profile. Use **Upcoming
   appointments**, **Appointment history**, **Intake**, **Documents** and **Tasks**. All results
   stay scoped to that patient and clinic. Start and submit intake as the synthetic patient
   using the [intake walkthrough](intake.md). The **Intake awaiting review** link opens the
   matching pending queue. Run the [mock extraction walkthrough](extraction-review.md) to create
   a review item and a failed job. Expect a single queue entry per review or terminal job, a
   document deep link, and a failure task that closes after successful retry.
6. Open `/staff/tasks`, select **New task**, choose **Urgent**, assign **Demo Provider A** and
   set a clinic-local due time in the past. Use a fictional note. Save and filter for overdue
   tasks. Edit it to **In progress**, save, then edit to **Completed**. Expect the work queue to
   exclude it and the task history to retain it. To check edit conflicts, open the same task in
   two windows, save in one, then submit the stale editor in the other. Expect a conflict.
7. Open `/staff/analytics`, select **Last 7 days**, then change to a custom range including only
   yesterday. Expect the daily series and cards to match the selected local dates. On an otherwise
   clean optional fixture, Harbor's yesterday has three visits, one completed, one cancelled
   and one no-show. Cancellation and completion rates are 33.33% each and no-show rate is 50%.
   Yesterday includes 180 available minutes and 30 booked minutes within that availability,
   giving 16.67% utilization. A custom day with no appointments shows zero volume and
   unavailable rates. Use the provider and service filters to compare a subset.
8. In **AI and automation**, inspect document status, extraction latency, approval outcomes and
   assistant usage. Exercise the local mock assistant from the
   [assistant guide](assistant.md) and check that mock activity is visible. Live cost and token
   values stay unavailable where no live metadata exists. Open **Notifications** in analytics
   and compare mock acceptance, SES acceptance and confirmed delivery. The optional fixture
   contributes one mock acceptance and no confirmed delivery. From the work queue, open the
   notification failure and inspect the outcome and appointment link.
9. Open Harbor's dashboard on desktop and in browser mobile emulation at 375 × 812. Open the
   menu by keyboard and follow a link. Expect no horizontal page scrolling. With **Live updates
   active** displayed, use a second session to book a same-day synthetic appointment in a valid
   availability slot. Expect the dashboard to update without refresh. In Network, filter for
   `realtime`. Expect one active operations EventSource at a time, periodic renewal, and closure
   when leaving active operations views. Changing Mesa appointments should not refresh Harbor.
10. As Mesa staff, try Harbor's dashboard URL and call
    `/api/analytics/appointments?clinicId=10000000-0000-4000-8000-000000000001` directly.
    Expect the route to go to **No access** and the API to return HTTP 403. Try a Harbor patient
    UUID against the Mesa patient detail API and expect HTTP 404. A patient session calling
    staff APIs must get HTTP 403. An unauthenticated session must get HTTP 401.
11. As the Harbor administrator open `/admin/activity` and filter by `task.completed`.
    Expect the event's time, actor and task ID. Repeat the API call as staff and expect HTTP 403.
    Record the observed results and suitable redacted evidence in the tracker.

## Read-only reconciliation in Supabase Studio

In local Studio's SQL editor, these queries read the Harbor synthetic records on their own source
tables. Add the same local date range as the browser when checking another period.

```sql
with context as (
  select id, timezone, (now() at time zone timezone)::date as local_day
  from public.clinics where name = 'Fictional Harbor Dental'
)
select a.status, count(*)
from public.appointments a join context c on c.id = a.clinic_id
where a.starts_at >= c.local_day::timestamp at time zone c.timezone
  and a.starts_at < (c.local_day + 1)::timestamp at time zone c.timezone
group by a.status
order by a.status;

select category, count(*) as active, count(*) filter (where due_at < now()) as overdue
from public.tasks
where clinic_id = '10000000-0000-4000-8000-000000000001'
  and status in ('open', 'in_progress')
group by category;

with context as (
  select id, timezone, (now() at time zone timezone)::date as local_day
  from public.clinics where name = 'Fictional Harbor Dental'
)
select (a.starts_at at time zone c.timezone)::date as clinic_day, a.status, count(*)
from public.appointments a join context c on c.id = a.clinic_id
where a.starts_at >= (c.local_day - 6)::timestamp at time zone c.timezone
  and a.starts_at < (c.local_day + 1)::timestamp at time zone c.timezone
group by 1, 2 order by 1, 2;

select status, count(*) as jobs,
  count(*) filter (where accepted_at is not null and provider_message_id like 'mock-%') as mock_accepted,
  count(*) filter (where accepted_at is not null and provider_message_id not like 'mock-%') as ses_accepted,
  count(*) filter (where delivered_at is not null) as deliveries
from public.notification_jobs
where clinic_id = '10000000-0000-4000-8000-000000000001'
group by status;

select provider, count(*) as extractions, avg(processing_ms) as mean_processing_ms,
  count(*) filter (where review_status = 'approved') as approvals,
  count(*) filter (where review_status = 'rejected') as rejections
from public.ai_extractions
where clinic_id = '10000000-0000-4000-8000-000000000001'
group by provider;
```

For database assertions, run `npx supabase test db --local` against a fresh disposable local
stack with the ordinary seeds. The [staff operations database test](../supabase/tests/database/staff_operations.test.sql)
includes fixed synthetic results for the 23-hour New York spring transition, overlapping
availability, two intake versions, job retries, provider usage, and notification states. Run
`npm run test:e2e -- --workers=1` using the mock worker setup in the README. Record the browser
and SQL walkthrough separately from paid verification or owner confirmation.
