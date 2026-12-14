# Appointment scheduling and Realtime

Milestone 04 uses fictional accounts and data. Run these checks against local Docker Supabase.
The application is a demo and is prohibited for clinical use.

## Start the local app in VS Code

1. Open the repository folder in VS Code and start Docker Desktop with Linux containers. In a
   PowerShell terminal at the repository root, install dependencies if needed and start Supabase.

   ```powershell
   npm.cmd ci
   npx.cmd --no-install supabase start
   $status = npx.cmd --no-install supabase status --output json 2>$null | ConvertFrom-Json
   ([uri]$status.DB_URL) | Format-List Host, Port
   ```

2. Verify the host and port are `127.0.0.1:54322` for the default local stack. Apply the new
   migrations without resetting your existing local data.

   ```powershell
   npx.cmd --no-install supabase migration up --local
   npm.cmd run dev
   ```

   For a fresh checkout, follow the [README setup](../README.md#local-setup-from-a-fresh-clone) to
   configure the ignored `.env` with the local project URL and publishable key. Open
   [the app](http://127.0.0.1:3000) and [Studio](http://127.0.0.1:54323) using these exact hosts.

3. Open the following accounts in independent browser profiles or in a regular browser, a
   private window and a second browser. Use the same application URL in each session.

   | Account                     | Fixture password                                 | Expected landing page   |
   | --------------------------- | ------------------------------------------------ | ----------------------- |
   | `patient.a@example.invalid` | `LocalDemo!20000000-0000-4000-8000-000000000001` | `/patient/dashboard`    |
   | `staff.a@example.invalid`   | `LocalDemo!20000000-0000-4000-8000-000000000002` | `/staff/dashboard`      |
   | `staff.b@example.invalid`   | `LocalDemo!20000000-0000-4000-8000-000000000005` | Mesa `/staff/dashboard` |
   | `admin.a@example.invalid`   | `LocalDemo!20000000-0000-4000-8000-000000000003` | `/admin/dashboard`      |

## Manual browser checks

### Set availability and book (V04.01, V04.03, V04.07)

1. In the Harbor staff session, click **Clinic appointments** to open `/staff/appointments`.
   Click **Manage services and availability**, then **Provider availability**.
   Harbor administrators can open the same scheduling tools at `/admin/appointments`.
2. Choose **Demo Provider A**. Choose an unused date at least two days ahead. Enter 9:00 a.m.
   and noon for that date under **Window starts** and **Window ends**. Click **Add availability
   window**. Expect **Availability window saved** and the new range in Harbor clinic time.
   Entering an end before the start should show a validation error.
3. Close settings. Set **Schedule date** to the same date, keep **Daily** selected, and wait for
   **Live updates on**. In the Mesa staff session, open its **Clinic appointments** and choose
   the same date. Wait for **Live updates on** there too.
4. In the Harbor patient session, click **Book an appointment** to open `/patient/book`.
   Choose **Demo exam (30 min)**, **Demo Provider A**, and the date you opened. Click **Find times**.
   The first time should be 9:00 a.m. and the last possible start should be 11:30 a.m. The
   times should display EDT or EST as appropriate for Harbor. An unused date with no provider
   window should return an empty list.
5. Choose 9:00 a.m. Check that **Review appointment** shows 9:00 to 9:30 in clinic time. Click
   **Confirm booking**, then **View my appointments** to open `/patient/appointments`. Expect an
   upcoming scheduled appointment. Use the SQL below to verify 30 minutes elapsed and both
   `booking_confirmation` and `appointment_reminder` exist for the same appointment.
6. Reopen the staff settings for that provider and try to remove the window with the active
   appointment. Confirm the prompt. Expect a conflict and the window to remain. This check
   leaves the appointment and availability in place.

### Watch authorized updates, move, and cancel (V04.04–V04.06)

1. Return the Harbor staff screen to the chosen date. During booking, the appointment should
   have appeared without a refresh. The Mesa screen should still show its own schedule. Use
   **Filter by provider**, **Filter by status**, **Search by patient name**, and **Weekly** to
   verify the staff view. Return to **Daily** and clear the filters before the next step.
2. On the patient’s **Upcoming** screen, click **Reschedule** for the new appointment. Click
   **Find times**, select 10:00 a.m., and click **Confirm reschedule**. Expect the list and Harbor
   staff view to show 10:00 a.m. The 9:00 a.m. slot should be offered again. Studio should show
   the old reminder as cancelled and a new reminder scheduled 24 hours before the new start.
3. In the Harbor staff screen, click **Confirm appointment**. The patient’s open appointment list
   should change to **Confirmed** without a refresh. To check the full staff transition sequence,
   create a second disposable booking through **Book for a patient**. Select the Harbor test
   patient and an unoccupied slot. Confirm the booking, click **Confirm appointment**, then
   **Check in** and **Complete appointment**. The completed visit should offer no status actions
   and should move to the patient's previous appointments.
4. For the first booking, click **Cancel appointment** as the patient and accept the confirmation
   dialog. Expect the appointment to move to **Previous appointments** and to show as **Cancelled**
   in the Harbor staff view. The 10:00 a.m. slot should be available again. Studio should show one
   `appointment_cancelled` job and no pending reminders for that appointment.
5. In the Mesa staff browser, try opening `/staff/appointments?clinic=10000000-0000-4000-8000-000000000001`.
   Expect **Clinic access unavailable**. In the Harbor patient browser, open `/staff/appointments`;
   expect the same access denial. The automated checks also exercise direct API and private
   Realtime topic authorization.

### Send two overlapping requests in the browser (V04.02)

In the verified Harbor patient browser, use a different unoccupied window created in the earlier
procedure. Open Developer Tools, select **Console**, set `day` below to that clinic date, and
run the following against the local app. It submits the first available slot twice.

```javascript
const day = '2030-04-15' // Replace with the date of the test window.
const clinicId = '10000000-0000-4000-8000-000000000001'
const providerId = '40000000-0000-4000-8000-000000000001'
const serviceId = '50000000-0000-4000-8000-000000000001'
const query = new URLSearchParams({ clinicId, providerId, serviceId, date: day })
const slotsResponse = await fetch('/api/appointments/slots?' + query)
if (!slotsResponse.ok) throw new Error('Could not load test slots.')
const [first] = await slotsResponse.json()
if (!first) throw new Error('Create a test availability window first.')

const body = JSON.stringify({ clinicId, providerId, serviceId, startsAt: first.startsAt })
const results = await Promise.all(
  [1, 2].map(() =>
    fetch('/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    }),
  ),
)
console.log(
  await Promise.all(
    results.map(async (response) => ({
      status: response.status,
      id: response.ok ? (await response.json()).id : undefined,
    })),
  ),
)
```

Expect one `201`, one `409`, and exactly one active row and its outbox jobs in Studio. Save
the returned appointment ID to inspect and clean up the test. The automated browser race also
sends overlapping starts 15 minutes apart, using two authenticated sessions.

## Inspect and clean up in Studio

In **SQL Editor → New query**, use the following read-only queries. Replace the date with the
start of your verification day. The appointment ID is visible in the first result table.

```sql
select id, provider_id, service_id, status,
  starts_at at time zone 'America/New_York' as harbor_start,
  ends_at at time zone 'America/New_York' as harbor_end,
  extract(epoch from (ends_at - starts_at)) / 60 as duration_minutes
from public.appointments
where clinic_id = '10000000-0000-4000-8000-000000000001'
  and starts_at >= timestamp '2030-04-15' at time zone 'America/New_York'
  and starts_at < (timestamp '2030-04-15' + interval '1 day') at time zone 'America/New_York'
order by starts_at;

select appointment_id, event_type, scheduled_at, status
from public.notification_jobs
where appointment_id::text = 'replace-with-test-appointment-uuid'
order by created_at, event_type;

select actor_id, action, entity_id, created_at
from public.audit_logs
where entity_id::text = 'replace-with-test-appointment-uuid'
order by created_at;

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.appointments'::regclass
  and conname = 'prevent_overlapping_appointments';
```

Expect the GiST exclusion definition to use `[)` and the three active statuses. Verify that
Studio is local and each test ID came from this walkthrough before cleaning up. Remove the test
window from **Provider availability** after all of its appointments are cancelled or completed.
The UI keeps cancellation history for audit. To remove the remaining disposable rows, substitute
only the new test appointment UUID in the transaction below. It rolls back by default. Review
the returned ID, then rerun with `commit;` only for the specific test record you intend to erase.
Repeat for each appointment you created.

```sql
begin;
create temporary table manual_test_visit on commit drop as
select id from public.appointments
where id::text = 'replace-with-test-appointment-uuid'
  and clinic_id = '10000000-0000-4000-8000-000000000001'
  and status in ('cancelled', 'completed');

delete from public.notification_jobs where appointment_id in (select id from manual_test_visit);
delete from public.audit_logs where entity_id in (select id from manual_test_visit)
  and action like 'appointment_%';
delete from public.appointments where id in (select id from manual_test_visit)
returning id;

rollback;
```

Broadcast records contain only refresh signals. Use the [authentication guide](authentication.md)
for account or inbox issues.

## API and scheduling rules

All paths below use `/api`. GET requests pass `clinicId` as a query parameter. Writes accept
`clinicId` in an application/json body from the same origin. Appointment and provider IDs are
UUIDs. Booking changes take ISO 8601 timestamps with an explicit offset. Date filters use clinic
dates in `YYYY-MM-DD` format.

| Method and path                      | Access and inputs                                                                                                                                                                |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/services`                      | Clinic members. Patients see active services.                                                                                                                                    |
| POST `/services`                     | Clinic staff/admin. `serviceId?`, `name`, `durationMinutes`, `active`.                                                                                                           |
| GET `/providers`                     | Clinic members. Provider names and specializations, plus whether future hours exist.                                                                                             |
| GET / POST `/providers/availability` | Clinic staff/admin. `providerId`, `page?` for reads. Writes accept `action` (`create`, `update`, `delete`), `windowId` for edits, and `startsAt`/`endsAt` when saving.           |
| GET `/appointments/slots`            | `providerId`, `serviceId`, `date`, `appointmentId?` when rescheduling. Returns only free start/end times.                                                                        |
| GET `/appointments`                  | Patient owns the visit or staff/admin belongs to that clinic. Optional `providerId`, `startDate`, `days` (1 or 7), `status`, `search`, `view` (`upcoming` or `history`), `page`. |
| POST `/appointments`                 | `providerId`, `serviceId`, `startsAt`. Staff/admin include `patientId`. Patient bookings resolve ownership from the session. Returns the appointment ID and HTTP 201.            |
| GET `/appointments/:id`              | A visible appointment and its clinic timezone.                                                                                                                                   |
| PATCH `/appointments/:id`            | Reschedule with `startsAt`. Keep the provider and service.                                                                                                                       |
| POST `/appointments/:id/cancel`      | Cancel an eligible appointment. Repeating a successful cancellation is safe.                                                                                                     |
| PATCH `/appointments/:id/status`     | Clinic staff/admin. `status`, status enum values listed below.                                                                                                                   |
| GET `/appointments/context`          | Clinic timezone.                                                                                                                                                                 |
| GET `/appointments/patients`         | Clinic staff/admin. Optional `search`; returns up to 50 matching clinic patient IDs and names.                                                                                   |
| GET `/appointments/realtime`         | An authenticated, same-origin event stream relays only refresh signals from the caller's private topic.                                                                          |

Invalid input returns 400, missing authentication 401, missing clinic permission 403, hidden or
missing resources 404, and scheduling conflicts 409. An in-process limit of 180 authorized
scheduling requests per account per minute returns 429. Hosted multi-instance deployments would
need a shared ingress limit to enforce a global quota. Scheduling database requests have an
eight-second client deadline.

Postgres locks the provider while booking or editing availability. When deriving duration it
also takes a shared lock on the active service. Slots start every 15 elapsed minutes from the
window start, end within that window and exclude occupied ranges. Availability edits must leave
active visits covered. Adjacent appointments are allowed. Rescheduling retains the same service
and provider, recalculates duration from the active service, and releases the old time atomically.
Existing appointment durations stay fixed until a reschedule. Provider windows use a maximum of
25 elapsed hours to allow a full fall DST day. A repeated clinic clock time requires selecting the
offset when editing hours. Appointment timestamps are stored as `timestamptz`.

Patients can reschedule or cancel their own future scheduled and confirmed appointments. Staff
can confirm scheduled visits, check in confirmed visits, complete checked-in visits, cancel
scheduled or confirmed visits, and mark unarrived visits as no-show after their scheduled start.
Cancellation, completion and no-show are terminal. An eligible write and its audit entry commit
together. Booking creates a confirmation, rescheduling a change notice, and cancellation a
cancellation notice. A new appointment reminder is queued when the visit is more than 24 hours
away. Rescheduling and cancellation invalidate pending or processing stale reminders. No external
delivery is part of this milestone.

Private Supabase Broadcast topics are scoped to clinic staff or the owning patient account.
Database RLS checks membership on channel authorization. Only a change signal is published.
Nitro subscribes to the private topic with the caller's session and relays refresh signals over a
same-origin event stream. The bearer remains on the server. Each stream renews after 20 seconds,
rechecking the session and authorization. The initial join and reconnect refresh the filtered list
through Nitro. Leaving the view closes the stream and clears retry and refresh timers. Nitro also
disconnects its Realtime subscription when the stream closes.

## Automated checks

`npm.cmd run test` runs the clinic timezone tests. `npx.cmd --no-install supabase test db --local`
runs rollback-based constraints, booking, outbox, and authorization assertions. With the dev server
port free, `npm.cmd run test:e2e` runs Chromium, including a real parallel request race, a 375 px
booking flow, tenant-scoped Realtime, and the previous authentication workflow. The E2E tests use
reserved fictional dates and clean up the test rows they create. Use a fresh local seed or a
disposable stack for pgTAP when your usual demo database contains manual fixture changes. The
[tracker](implementation-status.md#04--appointment-scheduling-and-realtime) records observed
results. The browser and Studio steps above are available for independent manual confirmation.
