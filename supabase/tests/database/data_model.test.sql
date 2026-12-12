begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Explicit inventories catch omitted tables or indexes rather than testing only discovered objects.
create temporary table expected_tables (name name primary key);
insert into expected_tables values
  ('clinics'), ('profiles'), ('clinic_memberships'), ('patients'), ('providers'), ('services'),
  ('availability'), ('appointments'), ('intake_forms'), ('documents'), ('document_jobs'),
  ('ai_extractions'), ('tasks'), ('knowledge_documents'), ('knowledge_chunks'), ('notifications'),
  ('notification_jobs'), ('audit_logs');

select has_table('public', name, 'Table exists: ' || name)
from expected_tables
order by name;

select ok(coalesce(relation.relrowsecurity, false), 'RLS is enabled on ' || expected.name)
from expected_tables as expected
left join pg_class as relation on relation.oid = to_regclass('public.' || expected.name)
order by expected.name;

-- Check effective grants. Milestone 03 allows scoped reads and keeps direct writes closed.
select ok(
  has_table_privilege(client.name, 'public.' || expected.name,
    'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN') = false
  and has_any_column_privilege(client.name, 'public.' || expected.name,
    'INSERT, UPDATE, REFERENCES') = false
  and has_any_column_privilege(client.name, 'public.' || expected.name, 'SELECT') = (
    client.name = 'authenticated' and expected.name not in ('document_jobs', 'notification_jobs')
  ),
  client.name || ' has the intended table and column grants on ' || expected.name
)
from expected_tables as expected
cross join (values ('anon'), ('authenticated')) as client(name)
order by client.name, expected.name;

select has_index('public', relation_name, index_name, 'Index exists: ' || index_name)
from (values
  ('clinic_memberships', 'clinic_memberships_user_clinic_idx'),
  ('appointments', 'appointments_clinic_starts_at_idx'),
  ('appointments', 'appointments_clinic_patient_starts_at_idx'),
  ('appointments', 'appointments_clinic_provider_starts_at_idx'),
  ('tasks', 'tasks_clinic_status_due_at_idx'),
  ('document_jobs', 'document_jobs_due_idx'),
  ('document_jobs', 'document_jobs_expired_lease_idx'),
  ('notification_jobs', 'notification_jobs_due_idx')
) as expected(relation_name, index_name);

select results_eq(
  $$
    select
      c.name,
      c.timezone,
      (select count(*) from clinic_memberships m where m.clinic_id = c.id),
      (select count(*) from patients p where p.clinic_id = c.id and p.user_id is not null),
      (select count(*) from patients p where p.clinic_id = c.id and p.user_id is null),
      (select count(*) from providers p where p.clinic_id = c.id),
      (select count(*) from services s where s.clinic_id = c.id),
      (select count(*) from availability a where a.clinic_id = c.id),
      (select count(*) from appointments a where a.clinic_id = c.id),
      (select count(*) from tasks t where t.clinic_id = c.id)
    from clinics c
    order by c.name
  $$,
  $$
    values
      ('Fictional Harbor Dental', 'America/New_York', 3::bigint, 1::bigint, 1::bigint,
        1::bigint, 2::bigint, 1::bigint, 2::bigint, 1::bigint),
      ('Fictional Mesa Dental', 'America/Phoenix', 3::bigint, 1::bigint, 1::bigint,
        1::bigint, 2::bigint, 1::bigint, 2::bigint, 1::bigint)
  $$,
  'Both fictional clinics contain the expected fixture counts'
);

select results_eq(
  $$
    select m.role::text, count(*)
    from clinic_memberships m
    join profiles p on p.id = m.user_id
    join auth.users u on u.id = p.id and u.email = p.email
    join auth.identities i on i.user_id = u.id and i.provider = 'email'
    where u.email like '%@example.invalid' and u.email_confirmed_at is not null
    group by m.role
    order by m.role::text
  $$,
  $$ values ('admin', 2::bigint), ('patient', 2::bigint), ('staff', 2::bigint) $$,
  'Each role has two local Supabase Auth identities linked to profiles and memberships'
);

select throws_ok(
  $$ insert into clinic_memberships (clinic_id, user_id, role)
     select clinic_id, user_id, 'admin' from clinic_memberships limit 1 $$,
  '23505', null, 'The same user cannot have two memberships in one clinic'
);
select throws_ok(
  $$ insert into profiles (id, name) values ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'Demo') $$,
  '23503', null, 'A profile requires an existing Auth user'
);
select throws_ok(
  $$ insert into patients (clinic_id, user_id, name)
     select a.id, p.user_id, 'Demo'
     from clinics a cross join patients p
     where a.id <> p.clinic_id and p.user_id is not null limit 1 $$,
  '23503', null, 'A patient account requires membership in the same clinic'
);
select throws_ok(
  $$ insert into providers (clinic_id, user_id, specialization)
     select a.id, p.user_id, 'Demo'
     from clinics a cross join providers p where a.id <> p.clinic_id limit 1 $$,
  '23503', null, 'A provider account requires membership in the same clinic'
);
select throws_ok(
  $$ insert into services (clinic_id, name, duration_minutes)
     select id, 'Invalid demo service', 0 from clinics limit 1 $$,
  '23514', null, 'Service duration must be positive'
);
select throws_ok(
  $$ insert into availability (clinic_id, provider_id, starts_at, ends_at)
     select clinic_id, provider_id, ends_at, starts_at from availability limit 1 $$,
  '23514', null, 'Availability rejects reversed ranges'
);
select throws_ok(
  $$ insert into availability (clinic_id, provider_id, starts_at, ends_at)
     select b.id, a.provider_id, a.starts_at, a.ends_at
     from availability a cross join clinics b where b.id <> a.clinic_id limit 1 $$,
  '23503', null, 'Availability cannot reference a different clinic provider'
);

select throws_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select clinic_id, patient_id, provider_id, service_id, starts_at, starts_at
     from appointments limit 1 $$,
  '23514', null, 'Appointments reject zero-length ranges'
);
select throws_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select clinic_id, patient_id, provider_id, service_id, starts_at, 'infinity'
     from appointments limit 1 $$,
  '23514', null, 'Appointments reject infinite ranges'
);
select throws_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select a.clinic_id, b.patient_id, a.provider_id, a.service_id,
       a.starts_at + interval '1 day', a.ends_at + interval '1 day'
     from appointments a cross join appointments b where a.clinic_id <> b.clinic_id limit 1 $$,
  '23503', null, 'An appointment cannot reference a different clinic patient'
);
select throws_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select a.clinic_id, a.patient_id, b.provider_id, a.service_id,
       a.starts_at + interval '1 day', a.ends_at + interval '1 day'
     from appointments a cross join appointments b where a.clinic_id <> b.clinic_id limit 1 $$,
  '23503', null, 'An appointment cannot reference a different clinic provider'
);
select throws_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select a.clinic_id, a.patient_id, a.provider_id, b.service_id,
       a.starts_at + interval '1 day', a.ends_at + interval '1 day'
     from appointments a cross join appointments b where a.clinic_id <> b.clinic_id limit 1 $$,
  '23503', null, 'An appointment cannot reference a different clinic service'
);
select throws_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select clinic_id, patient_id, provider_id, service_id,
       starts_at + interval '5 minutes', ends_at + interval '5 minutes'
     from appointments where status = 'confirmed' limit 1 $$,
  '23P01', null, 'Overlapping active appointments for one provider are rejected'
);
select lives_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select clinic_id, patient_id, provider_id, service_id, starts_at - interval '30 minutes', starts_at
     from appointments where id = '70000000-0000-4000-8000-000000000001' $$,
  'Adjacent active appointments for one provider are allowed'
);
select lives_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select clinic_id, patient_id, provider_id, service_id, starts_at, ends_at
     from appointments where status = 'cancelled' $$,
  'A cancelled appointment releases the slot'
);
select throws_ok(
  $$ update appointments set status = 'confirmed' where status = 'cancelled' $$,
  '23P01', null, 'Reactivating an overlapping cancelled appointment is rejected'
);
select lives_ok(
  $$ insert into appointments (clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
     select a.clinic_id, a.patient_id, a.provider_id, a.service_id, b.starts_at, b.ends_at
     from appointments a cross join appointments b
     where a.id = '70000000-0000-4000-8000-000000000001'
       and b.id = '70000000-0000-4000-8000-000000000003' $$,
  'Different providers may have overlapping appointment times'
);

select throws_ok(
  $$ insert into intake_forms (clinic_id, appointment_id, patient_id)
     select a.clinic_id, a.id, p.id
     from appointments a join patients p on p.clinic_id = a.clinic_id
     where p.id <> a.patient_id limit 1 $$,
  '23503', null, 'An intake version must belong to the appointment patient'
);
insert into intake_forms (clinic_id, appointment_id, patient_id)
select clinic_id, id, patient_id from appointments where id = '70000000-0000-4000-8000-000000000001';
select throws_ok(
  $$ insert into intake_forms (clinic_id, appointment_id, patient_id, version)
     select clinic_id, appointment_id, patient_id, version from intake_forms limit 1 $$,
  '23505', null, 'Intake versions are unique per appointment'
);
select throws_ok(
  $$ insert into tasks (clinic_id, assigned_to, title)
     select b.id, m.user_id, 'Demo task'
     from clinic_memberships m cross join clinics b where m.clinic_id <> b.id limit 1 $$,
  '23503', null, 'A task cannot be assigned to a member of a different clinic'
);
select throws_ok(
  $$ insert into notifications (clinic_id, user_id, message)
     select b.id, m.user_id, 'Demo notification'
     from clinic_memberships m cross join clinics b where m.clinic_id <> b.id limit 1 $$,
  '23503', null, 'A notification recipient must be a member of its clinic'
);
select throws_ok(
  $$ insert into audit_logs (clinic_id, actor_id, action, entity_id)
     select b.id, m.user_id, 'demo_action', b.id
     from clinic_memberships m cross join clinics b where m.clinic_id <> b.id limit 1 $$,
  '23503', null, 'An audit actor must be a member of its clinic'
);

select throws_ok(
  $$ insert into documents (clinic_id, patient_id, storage_path, content_type)
     select b.id, p.id, 'test-fixture.txt', 'text/plain'
     from patients p cross join clinics b where p.clinic_id <> b.id limit 1 $$,
  '23503', null, 'Document metadata cannot reference a different clinic patient'
);
insert into documents (clinic_id, patient_id, storage_path, content_type)
select clinic_id, id, 'test-fixture.txt', 'text/plain'
from patients where id = '30000000-0000-4000-8000-000000000001';

select throws_ok(
  $$ insert into document_jobs (clinic_id, document_id, idempotency_key)
     select b.id, d.id, 'other-clinic-document'
     from documents d cross join clinics b where d.clinic_id <> b.id limit 1 $$,
  '23503', null, 'A document job cannot reference a different clinic document'
);
select throws_ok(
  $$ insert into ai_extractions (clinic_id, document_id, original_result, model, prompt_version)
     select b.id, d.id, '{}', 'demo-model', 'demo-v1'
     from documents d cross join clinics b where d.clinic_id <> b.id limit 1 $$,
  '23503', null, 'An extraction cannot reference a different clinic document'
);
select throws_ok(
  $$ insert into document_jobs (clinic_id, document_id, status, idempotency_key)
     select clinic_id, id, 'processing', 'missing-lease' from documents limit 1 $$,
  '23514', null, 'A processing document job requires an expiring lease'
);
select throws_ok(
  $$ insert into document_jobs (clinic_id, document_id, attempts, idempotency_key)
     select clinic_id, id, 4, 'too-many-attempts' from documents limit 1 $$,
  '23514', null, 'Document job attempts cannot exceed the maximum'
);
insert into document_jobs (clinic_id, document_id, idempotency_key)
select clinic_id, id, 'demo-document-job' from documents limit 1;
select throws_ok(
  $$ insert into document_jobs (clinic_id, document_id, idempotency_key)
     select clinic_id, id, 'second-active-job' from documents limit 1 $$,
  '23505', null, 'Only one active job may process a document'
);
select throws_ok(
  $$ insert into document_jobs (clinic_id, document_id, idempotency_key, status)
     select clinic_id, id, 'demo-document-job', 'failed' from documents limit 1 $$,
  '23505', null, 'Document job idempotency keys remain unique after completion'
);

insert into knowledge_documents (clinic_id, title, content)
select id, 'Demo policy', 'Fictional policy test' from clinics limit 1;
select throws_ok(
  $$ insert into knowledge_chunks (clinic_id, document_id, chunk_index, text)
     select b.id, d.id, 0, 'Demo chunk'
     from knowledge_documents d cross join clinics b where d.clinic_id <> b.id limit 1 $$,
  '23503', null, 'A knowledge chunk cannot reference a different clinic article'
);

select throws_ok(
  $$ insert into notification_jobs (clinic_id, appointment_id, event_type, scheduled_at, idempotency_key)
     select b.id, a.id, 'booking_confirmation', now(), 'other-clinic-outbox'
     from appointments a cross join clinics b where a.clinic_id <> b.id limit 1 $$,
  '23503', null, 'An outbox job cannot reference a different clinic appointment'
);
insert into notification_jobs (clinic_id, appointment_id, event_type, scheduled_at, idempotency_key)
select clinic_id, id, 'booking_confirmation', now(), 'demo-outbox-job'
from appointments where id = '70000000-0000-4000-8000-000000000001';
select throws_ok(
  $$ insert into notification_jobs (
       clinic_id, appointment_id, event_type, scheduled_at, idempotency_key
     )
     select clinic_id, appointment_id, event_type, scheduled_at, idempotency_key
     from notification_jobs limit 1 $$,
  '23505', null, 'Outbox idempotency keys are unique'
);

select * from finish();
rollback;
