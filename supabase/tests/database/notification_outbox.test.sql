begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

\set harbor '10000000-0000-4000-8000-000000000001'
\set mesa '10000000-0000-4000-8000-000000000002'
\set visit '70000000-0000-4000-8000-000000000001'
\set unclaimed '70000000-0000-4000-8000-000000000002'

select is((select schedule from cron.job where jobname = 'dispatch-notifications'),
  '*/5 * * * *', 'Cron is defined at five-minute intervals');
select is((select active from cron.job where jobname = 'dispatch-notifications'),
  false, 'Cron starts disabled');
select ok(not has_function_privilege('authenticated', 'public.claim_notification_jobs(integer)', 'EXECUTE'),
  'Ordinary clients cannot claim jobs');
select ok(not has_function_privilege('anon', 'public.begin_notification_send(uuid,uuid)', 'EXECUTE'),
  'Anonymous clients cannot begin sends');

insert into notification_jobs (clinic_id, appointment_id, event_type, scheduled_at, idempotency_key)
values
  (:'harbor', :'visit', 'booking_confirmation', now() - interval '2 minutes', 'test-accept'),
  (:'harbor', :'visit', 'booking_confirmation', now() - interval '1 minute', 'test-retry'),
  (:'harbor', :'visit', 'booking_confirmation', now() + interval '1 hour', 'test-future');
update notification_jobs set max_attempts = 2 where idempotency_key = 'test-retry';

set local role service_role;
select job_id, claim_id from claim_notification_jobs(1) \gset accepted_
select is(begin_notification_send(:'accepted_job_id', :'accepted_claim_id')->>'outcome', 'send',
  'An authorized current claim prepares a send');
select is(begin_notification_send(:'accepted_job_id', :'accepted_claim_id'), null::jsonb,
  'A started send cannot begin again');
select is(settle_notification_job(:'accepted_job_id', gen_random_uuid(), 'accepted', 'mock-stale'),
  null::notification_job_status, 'The wrong claim cannot settle');
select is(settle_notification_job(:'accepted_job_id', :'accepted_claim_id', 'accepted', 'mock-accepted')::text,
  'accepted', 'Acceptance settles the matching claim');
reset role;
select ok((select accepted_at is not null and processed_at is not null and delivered_at is null
  and provider_message_id = 'mock-accepted' from notification_jobs where idempotency_key = 'test-accept'),
  'Acceptance stores safe evidence without claiming delivery');

select job_id, claim_id from claim_notification_jobs(1) \gset retry_
select is(begin_notification_send(:'retry_job_id', :'retry_claim_id')->>'outcome', 'send', 'Second job is eligible');
select is(settle_notification_job(:'retry_job_id', :'retry_claim_id', 'retry', null, 'provider_throttled')::text,
  'pending', 'A definitive throttle schedules retry');
select ok((select next_attempt_at between clock_timestamp() + interval '55 seconds'
  and clock_timestamp() + interval '65 seconds' from notification_jobs where id = :'retry_job_id'),
  'The first retry waits one minute');
select is((select count(*) from claim_notification_jobs(10)), 0::bigint,
  'Accepted, future, and backed-off jobs cannot be claimed');

update notification_jobs set next_attempt_at = now() - interval '1 second' where id = :'retry_job_id';
select job_id, claim_id from claim_notification_jobs(1) \gset second_
select isnt(:'second_claim_id'::uuid, :'retry_claim_id'::uuid, 'A second attempt rotates the claim identifier');
select is(begin_notification_send(:'second_job_id', :'second_claim_id')->>'outcome', 'send', 'Retry can begin');
select is(settle_notification_job(:'second_job_id', :'second_claim_id', 'retry', null, 'provider_throttled')::text,
  'failed', 'Retry cap stops automatic processing');
select is((select status::text from appointments where id = :'visit'), 'confirmed',
  'Email failure leaves the visit committed');

update notification_jobs set scheduled_at = now() - interval '2 seconds' where idempotency_key = 'test-future';
select job_id, claim_id from claim_notification_jobs(1) \gset interrupted_
update notification_jobs set lease_expires_at = now() - interval '1 second' where id = :'interrupted_job_id';
select job_id, claim_id from claim_notification_jobs(1) \gset recovered_
select is(:'recovered_job_id'::uuid, :'interrupted_job_id'::uuid, 'Expired pre-send work can be reclaimed');
select is(begin_notification_send(:'interrupted_job_id', :'interrupted_claim_id'), null::jsonb,
  'An expired claimant cannot begin a recovered send');
select is(begin_notification_send(:'recovered_job_id', :'recovered_claim_id')->>'outcome', 'send',
  'The recovered claimant records the send boundary');
update notification_jobs set lease_expires_at = now() - interval '1 second' where id = :'recovered_job_id';
select is((select count(*) from claim_notification_jobs(10)), 0::bigint, 'Expired in-flight sends are not reclaimed');
select is((select status::text from notification_jobs where id = :'recovered_job_id'), 'uncertain',
  'Expiry after the send boundary requires reconciliation');
select is(settle_notification_job(:'recovered_job_id', :'recovered_claim_id', 'accepted', 'mock-late'),
  null::notification_job_status, 'A stale settlement cannot overwrite uncertainty');

insert into notification_jobs (clinic_id, appointment_id, event_type, scheduled_at, idempotency_key,
  appointment_starts_at)
select clinic_id, id, 'appointment_reminder', now() - interval '1 second', 'test-stale',
  starts_at - interval '1 hour' from appointments where id = :'visit';
select job_id, claim_id from claim_notification_jobs(1) \gset stale_
select is(begin_notification_send(:'stale_job_id', :'stale_claim_id')->>'outcome', 'cancelled',
  'A reminder for a stale timestamp never enters the send boundary');

insert into intake_forms (clinic_id, appointment_id, patient_id, status, submitted_at)
select clinic_id, id, patient_id, 'submitted', now() from appointments where id = :'visit';
insert into notification_jobs (clinic_id, appointment_id, event_type, scheduled_at, idempotency_key,
  appointment_starts_at)
select clinic_id, id, 'intake_reminder', now() - interval '1 second', 'test-intake', starts_at
from appointments where id = :'visit';
select job_id, claim_id from claim_notification_jobs(1) \gset intake_
select is(begin_notification_send(:'intake_job_id', :'intake_claim_id')->>'outcome', 'cancelled',
  'An intake submission suppresses its outstanding reminder');

insert into notification_jobs (clinic_id, appointment_id, event_type, scheduled_at, idempotency_key)
values (:'harbor', :'unclaimed', 'booking_confirmation', now(), 'test-unclaimed');
select job_id, claim_id from claim_notification_jobs(1) \gset unclaimed_
select is(begin_notification_send(:'unclaimed_job_id', :'unclaimed_claim_id')->>'outcome', 'failed',
  'An unclaimed patient has no authorized recipient');
select is((select count(*) from notifications), 3::bigint, 'In-app items exist independently and retries do not duplicate them');

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
select is((select count(*) from notifications), 0::bigint, 'Another clinic cannot see the inbox');
select throws_ok(format('select mark_patient_notifications_read(%L)', :'harbor'),
  '42501', null, 'Another clinic cannot change read state');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*) from notifications), 0::bigint, 'Staff cannot see patient messages');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select id from notifications order by id limit 1 \gset inbox_
select is(mark_patient_notifications_read(:'harbor', :'inbox_id'), 1, 'Patient marks one owned message');
select is(mark_patient_notifications_read(:'harbor', :'inbox_id'), 0, 'Repeated mark-read is idempotent');
select is(mark_patient_notifications_read(:'harbor'), 2, 'Patient marks all remaining owned messages');
select is((select count(*) from notifications where read_at is null), 0::bigint, 'All owned messages are read');
select throws_ok($$ update notifications set message = 'tampered' $$, '42501', null, 'Protected fields cannot be updated');
reset role;

select * from finish();
rollback;
