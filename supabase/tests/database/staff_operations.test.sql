begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

\set harbor '10000000-0000-4000-8000-000000000001'
\set mesa '10000000-0000-4000-8000-000000000002'
\set patient '30000000-0000-4000-8000-000000000001'
\set provider '40000000-0000-4000-8000-000000000001'
\set service '50000000-0000-4000-8000-000000000001'
\set staff '20000000-0000-4000-8000-000000000002'
\set mesa_staff '20000000-0000-4000-8000-000000000005'
\set visit 'b1000000-0000-4000-8000-000000000002'
\set failed_document 'b2000000-0000-4000-8000-000000000001'
\set failed_job 'b3000000-0000-4000-8000-000000000001'

-- New York enters daylight saving time on March 8. Its local day is [05:00Z, 04:00Z).
insert into appointments (id, clinic_id, patient_id, provider_id, service_id, starts_at, ends_at, status)
select id::uuid, :'harbor', :'patient', :'provider', :'service', starts::timestamptz,
  starts::timestamptz + interval '30 minutes', status::appointment_status
from (values
  ('b1000000-0000-4000-8000-000000000001', '2026-03-08T04:59Z', 'completed'),
  (:'visit', '2026-03-08T05:00Z', 'completed'),
  ('b1000000-0000-4000-8000-000000000003', '2026-03-08T14:00Z', 'completed'),
  ('b1000000-0000-4000-8000-000000000004', '2026-03-08T15:00Z', 'cancelled'),
  ('b1000000-0000-4000-8000-000000000005', '2026-03-08T16:00Z', 'no_show'),
  ('b1000000-0000-4000-8000-000000000006', '2026-03-09T04:00Z', 'completed'),
  ('b1000000-0000-4000-8000-000000000007', '2100-03-08T15:00Z', 'scheduled')
) as visits(id, starts, status);

insert into availability (clinic_id, provider_id, starts_at, ends_at) values
  (:'harbor', :'provider', '2026-03-08T14:00Z', '2026-03-08T16:00Z'),
  (:'harbor', :'provider', '2026-03-08T15:00Z', '2026-03-08T17:00Z');

insert into intake_forms (clinic_id, appointment_id, patient_id, status, version, created_at, submitted_at, reviewed_at)
values (:'harbor', :'visit', :'patient', 'changes_requested', 1, '2026-03-08T10:00Z', '2026-03-08T10:00Z', '2026-03-08T10:05Z'),
  (:'harbor', :'visit', :'patient', 'approved', 2, '2026-03-08T11:00Z', '2026-03-08T11:00Z', '2026-03-08T11:10Z'),
  (:'harbor', 'b1000000-0000-4000-8000-000000000003', :'patient', 'submitted', 1,
    '2026-03-08T12:00Z', '2026-03-08T12:00Z', null);

insert into documents (id, clinic_id, patient_id, storage_path, content_type, created_at)
values (:'failed_document', :'harbor', :'patient', 'fictional-analytics-failed.txt', 'text/plain', '2026-03-08T11:00Z'),
  ('b2000000-0000-4000-8000-000000000002', :'harbor', :'patient', 'fictional-analytics-success.txt', 'text/plain', '2026-03-08T11:00Z');

insert into document_jobs (id, clinic_id, document_id, idempotency_key, created_at)
values (:'failed_job', :'harbor', :'failed_document', 'analytics-failure', '2026-03-08T11:00Z');
insert into document_jobs (clinic_id, document_id, idempotency_key, status, attempts, created_at, first_claimed_at, finished_at)
values (:'harbor', 'b2000000-0000-4000-8000-000000000002', 'analytics-success', 'succeeded', 2,
  '2026-03-08T11:00Z', '2026-03-08T11:01Z', '2026-03-08T11:02Z');

set local role service_role;
select is((select attempt from claim_document_job(60, :'failed_document')), 1, 'Worker claims the synthetic extraction');
select ok(settle_document_extraction(:'failed_job', 1, 'permanent', 'invalid_output'), 'Worker settles the permanent failure');
select is(settle_document_extraction(:'failed_job', 1, 'permanent', 'invalid_output'), false, 'Duplicate settlement is fenced');
reset role;
update document_jobs set first_claimed_at = '2026-03-08T11:01Z', finished_at = '2026-03-08T11:04Z'
where id = :'failed_job';
select results_eq(
  format('select category::text, priority::text, clinic_id from tasks where source_key = %L',
    'document-job:' || :'failed_job'),
  format('values (%L::text, %L::text, %L::uuid)', 'extraction_failure', 'high', :'harbor'),
  'One high-priority extraction failure task belongs to the originating clinic'
);

insert into ai_extractions (clinic_id, document_id, original_result, verified_correction, model, prompt_version,
  provider, review_status, processing_ms, created_at)
values (:'harbor', 'b2000000-0000-4000-8000-000000000002', '{}', '{"fictional":true}',
  'mock', 'test', 'mock', 'approved', 200, '2026-03-08T11:00Z');
insert into extraction_usage (clinic_id, job_id, claim_attempt, provider, model, used_fallback,
  reserved_micro_usd, estimated_cost_micro_usd, input_tokens, output_tokens, outcome, created_at)
values (:'harbor', :'failed_job', 1, 'openai', 'fixture', false, 150, null, null, null, 'timeout', '2026-03-08T11:00Z'),
  (:'harbor', :'failed_job', 1, 'claude', 'fixture', true, 150, 120, 100, 20, 'success', '2026-03-08T11:00Z');

insert into assistant_usage (clinic_id, actor_id, operation, reserved_micro_usd, created_at, metrics)
values (:'harbor', '20000000-0000-4000-8000-000000000001', 'chat', 0, '2026-03-08T11:00Z',
  '{"mode":"mock","outcome":"insufficient","durationMs":100,"vectorMs":20,"attempts":[]}'),
  (:'harbor', '20000000-0000-4000-8000-000000000001', 'chat', 100, '2026-03-08T11:02Z',
  '{"mode":"live","outcome":"answered","durationMs":300,"vectorMs":30,"citations":1,
   "attempts":[{"provider":"claude","fallback":true,"inputTokens":80,"outputTokens":12,"durationMs":50,"estimatedCostMicroUsd":70}]}');

insert into notification_jobs (clinic_id, appointment_id, event_type, status, scheduled_at,
  idempotency_key, attempts, provider_message_id, accepted_at, created_at)
select :'harbor', :'visit', 'booking_confirmation', status::notification_job_status,
  '2026-03-08T11:00Z', key, attempts, message, accepted::timestamptz, '2026-03-08T11:00Z'
from (values
  ('accepted', 'staff-fixture-mock', 1, 'mock-fixture', '2026-03-08T11:01Z'),
  ('accepted', 'staff-fixture-ses', 2, 'synthetic-ses-id', '2026-03-08T11:01Z'),
  ('failed', 'staff-fixture-failure', 1, null, null),
  ('pending', 'staff-fixture-pending', 0, null, null),
  ('cancelled', 'staff-fixture-cancelled', 0, null, null)
) as events(status, key, attempts, message, accepted);

select ok(not has_function_privilege('anon', 'public.get_staff_analytics(uuid,text,date,date,uuid,uuid,public.appointment_status,text)',
  'execute'), 'Anonymous aggregate execution is denied');
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok(format('select get_staff_analytics(%L, %L)', :'harbor', 'overview'),
  '42501', null, 'Patients cannot invoke staff analytics');
select lives_ok(format('select request_clinic_assistance(%L)', :'harbor'), 'A patient can request clinic assistance');
select lives_ok(format('select request_clinic_assistance(%L)', :'harbor'), 'Repeat request returns successfully');
select throws_ok(format('select request_clinic_assistance(%L)', :'mesa'),
  '42501', null, 'Assistance cannot target another clinic');

set local request.jwt.claim.sub = :'mesa_staff';
select throws_ok(format('select get_staff_analytics(%L, %L)', :'harbor', 'appointments'),
  '42501', null, 'A second clinic staff user cannot read Harbor analytics');
select throws_ok(format('select list_staff_notification_failures(%L)', :'harbor'),
  '42501', null, 'A second clinic staff user cannot read Harbor notification failures');
select is((select count(*) from tasks where clinic_id = :'harbor'), 0::bigint, 'Direct task RLS still applies');

set local request.jwt.claim.sub = :'staff';
select is((select count(*) from tasks where category = 'assistance'), 1::bigint, 'One active assistance task exists');
select is((select count(*) from list_task_assignees(:'harbor')), 2::bigint, 'Only same-clinic staff and admins are listed');
select is((select count(*) from audit_logs), 0::bigint, 'Staff cannot read admin audit activity');
select is((select count(*) from list_staff_notification_failures(:'harbor')), 1::bigint, 'The failure list contains one actionable job');
select throws_ok(format('select manage_administrative_task(%L, %L, %L, %L, assignee => %L)',
  :'harbor', 'Fictional task', 'high', 'open', :'mesa_staff'),
  '22023', null, 'A task cannot be assigned to another clinic');
select (manage_administrative_task(:'harbor', 'Fictional task', 'urgent', 'open',
  assignee => :'staff', deadline => '2026-03-08T11:00Z')).id as task_id \gset
select throws_ok(format('select manage_administrative_task(%L, %L, %L, %L, %L, 0)',
  :'harbor', 'Fictional task', 'urgent', 'completed', :'task_id'),
  '40001', null, 'Open tasks cannot skip directly to completed');
select is((manage_administrative_task(:'harbor', 'Fictional task', 'urgent', 'in_progress',
  :'task_id', 0, :'staff')).revision, 1, 'Starting a task increments its revision');
select throws_ok(format('select manage_administrative_task(%L, %L, %L, %L, %L, 0)',
  :'harbor', 'Stale write', 'low', 'in_progress', :'task_id'),
  '40001', null, 'Stale task writes do not overwrite newer state');
select is((manage_administrative_task(:'harbor', 'Fictional task', 'urgent', 'completed',
  :'task_id', 1, :'staff')).status::text, 'completed', 'In-progress task can complete');
select throws_ok(format('select manage_administrative_task(%L, %L, %L, %L, %L, 2)',
  :'harbor', 'Fictional task', 'low', 'open', :'task_id'),
  '40001', null, 'A completed task cannot reopen');

select get_staff_analytics(:'harbor', 'appointments', '2026-03-08', '2026-03-08') as visits \gset
select is((:'visits'::jsonb #>> '{metrics,Appointments}')::int, 4, 'Only the four starts in the DST-shortened local day count');
select is((:'visits'::jsonb #>> '{metrics,Completed (elapsed)}')::int, 2, 'Two elapsed completed visits');
select is((:'visits'::jsonb #>> '{metrics,Cancellation rate (%)}')::numeric, 25.00, 'One of four elapsed closed visits was cancelled');
select is((:'visits'::jsonb #>> '{metrics,No-show rate (%)}')::numeric, 33.33, 'No-show denominator omits cancellation');
select is((:'visits'::jsonb #>> '{metrics,Available minutes}')::numeric, 180::numeric, 'Overlapping availability counts once');
select is((:'visits'::jsonb #>> '{metrics,Provider utilization (%)}')::numeric, 16.67, '30 booked minutes overlap the 180 available minutes');
select is(get_staff_analytics(:'harbor', 'appointments', '2100-03-08', '2100-03-08') #>> '{metrics,Completion rate (%)}',
  null::text, 'Future-only population has no elapsed completion denominator');
select throws_ok(format('select get_staff_analytics(%L, %L, %L, %L)',
  :'harbor', 'appointments', '2020-01-01', '2020-06-01'), '22023', null, 'Direct RPC rejects an excessive range');

select get_staff_analytics(:'harbor', 'intake', '2026-03-08', '2026-03-08') as intake \gset
select is((:'intake'::jsonb #>> '{metrics,Unique forms}')::int, 2, 'Intake versions do not inflate unique forms');
select is((:'intake'::jsonb #>> '{metrics,Awaiting review}')::int, 1, 'One latest form awaits review');
select is((:'intake'::jsonb #>> '{metrics,Mean intake review time (s)}')::numeric, 600::numeric, 'Latest valid timing excludes history and missing values');

select get_staff_analytics(:'harbor', 'automation', '2026-03-08', '2026-03-08') as automation \gset
select is((:'automation'::jsonb #>> '{metrics,Unique ready uploads}')::int, 2, 'Retries do not inflate unique documents');
select is((:'automation'::jsonb #>> '{metrics,Document jobs with retries}')::int, 1, 'A retried job is counted once');
select is((:'automation'::jsonb #>> '{metrics,Mean document job duration (s)}')::numeric, 120::numeric, 'One 180-second and one 60-second document job');
select is((:'automation'::jsonb #>> '{metrics,Mean AI processing time (ms)}')::numeric, 200::numeric, 'AI latency matches recorded extraction metadata');
select is((:'automation'::jsonb #>> '{metrics,Mock extraction results}')::int, 1, 'Mock result is shown separately');
select is((:'automation'::jsonb #>> '{metrics,Live extraction input tokens}')::int, 100, 'Unknown usage is excluded from token sums');
select is((:'automation'::jsonb #>> '{metrics,Live estimated extraction cost (micro USD)}')::int, 120, 'Only recorded live cost contributes');
select is((:'automation'::jsonb #>> '{metrics,Live extraction fallback call rate (%)}')::numeric, 50::numeric, 'One of two reserved provider calls is a fallback');
select is((:'automation'::jsonb #>> '{series,Assistant requests by outcome,insufficient}')::int, 1, 'Abstention is counted as its own outcome');
select is((:'automation'::jsonb #>> '{metrics,Responses with citations}')::int, 1, 'One response has validated citations');
select is((:'automation'::jsonb #>> '{metrics,Mean vector retrieval time (ms)}')::numeric, 25::numeric, 'Both vector retrieval samples contribute');
select is((:'automation'::jsonb #>> '{metrics,Live mean assistant generation attempt (ms)}')::numeric, 50::numeric, 'Only the live generation attempt contributes');

select get_staff_analytics(:'harbor', 'notifications', '2026-03-08', '2026-03-08') as notifications \gset
select is((:'notifications'::jsonb #>> '{metrics,Notification jobs}')::int, 5, 'Notification attempts do not inflate job counts');
select is((:'notifications'::jsonb #>> '{metrics,Pending jobs}')::int, 1, 'Only one job is pending');
select is((:'notifications'::jsonb #>> '{metrics,Mock acceptances}')::int, 1, 'Mock acceptance is separate');
select is((:'notifications'::jsonb #>> '{metrics,SES acceptances}')::int, 1, 'Synthetic SES acceptance has a non-mock message ID');
select is((:'notifications'::jsonb #>> '{metrics,Confirmed delivery events}')::int, 0, 'Acceptance is not counted as delivery');
select is((:'notifications'::jsonb -> 'metrics' ->> 'Acceptance rate, all modes (%)')::numeric, 66.67,
  'Two of three terminal eligible jobs were accepted');

reset role;
select is((select count(*) from audit_logs where entity_id = :'task_id' and action = 'task.completed'),
  1::bigint, 'A task completion writes one audit event');

-- Use a clinic created inside this transaction so the complete overview can be checked together.
\set overview_clinic 'b4000000-0000-4000-8000-000000000001'
\set overview_patient 'b4000000-0000-4000-8000-000000000002'
\set overview_provider 'b4000000-0000-4000-8000-000000000003'
\set overview_service 'b4000000-0000-4000-8000-000000000004'
\set overview_visit 'b4000000-0000-4000-8000-000000000005'
insert into clinics (id, name, timezone) values (:'overview_clinic', 'Fictional Operations Test', 'America/New_York');
insert into clinic_memberships (clinic_id, user_id, role) values (:'overview_clinic', :'staff', 'staff');
insert into patients (id, clinic_id, name) values (:'overview_patient', :'overview_clinic', 'Fictional Operations Patient');
insert into providers (id, clinic_id, user_id, specialization)
values (:'overview_provider', :'overview_clinic', :'staff', 'Fictional administration');
insert into services (id, clinic_id, name, duration_minutes)
values (:'overview_service', :'overview_clinic', 'Fictional Operations Visit', 30);
insert into appointments (id, clinic_id, patient_id, provider_id, service_id, starts_at, ends_at, status)
values (:'overview_visit', :'overview_clinic', :'overview_patient', :'overview_provider', :'overview_service',
  statement_timestamp(), statement_timestamp() + interval '30 minutes', 'checked_in');
insert into intake_forms (clinic_id, appointment_id, patient_id, status, submitted_at)
values (:'overview_clinic', :'overview_visit', :'overview_patient', 'submitted', now());
insert into documents (clinic_id, patient_id, storage_path, content_type)
values (:'overview_clinic', :'overview_patient', 'fictional-overview-pending.txt', 'text/plain');
insert into tasks (clinic_id, title, due_at) values (:'overview_clinic', 'Fictional overdue task', now() - interval '1 hour');

set local role authenticated;
set local request.jwt.claim.sub = :'staff';
select is(get_staff_analytics(:'overview_clinic', 'overview')->'metrics', '{
  "Appointments today":1,"Checked in today":1,"Completed today":0,"Cancelled today":0,"No-show today":0,
  "Upcoming today":0,"Intake awaiting review":1,"Intake corrections":0,"Documents awaiting processing":1,
  "Document processing follow-ups":0,"Extractions awaiting review":0,"Open tasks":1,"Overdue tasks":1,
  "Notification follow-ups":0
}'::jsonb, 'Every daily dashboard indicator matches the isolated local-day fixture');
reset role;
select * from finish();
rollback;
