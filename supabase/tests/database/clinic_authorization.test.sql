begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Pair each authenticated context with a distinct fixture identity.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values (
  '21000000-0000-4000-8000-000000000001', 'authorization-probe@example.invalid', now(),
  '{"name":"Fictional Probe","clinic_id":"10000000-0000-4000-8000-000000000001","role":"admin"}'
);
select is(
  (select role::text from clinic_memberships where user_id = '21000000-0000-4000-8000-000000000001'),
  'patient', 'Auth bootstrap ignores requested administrator metadata'
);

insert into knowledge_documents (id, clinic_id, title, content, published, ingestion_status, indexed_model, chunk_count) values
  ('81000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    'Fictional published', 'Sample policy', true, 'ready', 'fixture', 1),
  ('81000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
    'Fictional draft', 'Sample policy', false, 'pending', null, 0),
  ('81000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002',
    'Fictional other clinic', 'Sample policy', true, 'ready', 'fixture', 1);
insert into knowledge_chunks (clinic_id, document_id, chunk_index, text, embedding_model)
select clinic_id, id, 0, content, 'fixture' from knowledge_documents where title like 'Fictional %';

insert into documents (clinic_id, patient_id, storage_path, content_type)
select clinic_id, id, id::text || '.txt', 'text/plain' from patients;
insert into storage.objects (bucket_id, name)
select 'patient-documents', storage_path from documents;
insert into storage.objects (bucket_id, name) values ('clinic-knowledge', 'test-policy.txt');

select ok(
  (select bool_and(relrowsecurity) from pg_class
   where relnamespace = 'public'::regnamespace and relkind = 'r'),
  'Every public application table has RLS enabled'
);
select ok(
  (select not public from storage.buckets where id = 'patient-documents'),
  'Patient object fixture bucket is private'
);

set local role anon;
select is((select count(*) from registration_clinics()), 2::bigint, 'Public clinic directory returns two clinic names');
select throws_ok($$ select * from patients $$, '42501', null, 'Anonymous patient reads are denied');
select throws_ok($$ select * from clinic_memberships $$, '42501', null, 'Anonymous membership reads are denied');
select throws_ok(
  $$ select issue_clinic_invitation('10000000-0000-4000-8000-000000000001', 'probe@example.invalid', 'staff') $$,
  '42501', null, 'Anonymous callers cannot issue invitations'
);
select is((select count(*) from storage.objects), 0::bigint, 'Anonymous clients cannot list private objects');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select count(*) from profiles), 1::bigint, 'Patient A can read their own profile only');
select is((select count(*) from clinics), 1::bigint, 'Patient A can read their own clinic only');
select is((select count(*) from clinic_memberships), 1::bigint, 'Patient A sees only their own membership');
select is((select count(*) from patients), 1::bigint, 'Patient A sees one patient record');
select is(
  (select id from patients), '30000000-0000-4000-8000-000000000001'::uuid,
  'Patient A sees their own patient record'
);
select is((select count(*) from appointments), 1::bigint, 'Patient A sees one appointment');
select is((select count(*) from documents), 1::bigint, 'Patient A sees one private document');
select is((select count(*) from storage.objects), 1::bigint, 'Patient A sees only their private object');
select is((select count(*) from tasks), 0::bigint, 'Patient A cannot see staff tasks');
select is((select count(*) from audit_logs), 0::bigint, 'Patient A cannot see audit logs');
select is((select count(*) from knowledge_documents where title like 'Fictional %'), 1::bigint, 'Patient A sees published clinic knowledge only');
select is((select count(*) from knowledge_chunks where embedding_model = 'fixture'), 1::bigint, 'Draft and other-clinic chunks are private');
select throws_ok(
  $$ update clinic_memberships set role = 'admin' $$, '42501', null, 'Patient cannot self-promote'
);
select throws_ok(
  $$ insert into patients (clinic_id, name) values ('10000000-0000-4000-8000-000000000002', 'Unauthorized') $$,
  '42501', null, 'Patient cannot insert an unauthorized record'
);
select throws_ok($$ delete from patients $$, '42501', null, 'Patient cannot delete records');
select throws_ok($$ select * from document_jobs $$, '42501', null, 'Document jobs have no client grant');
select throws_ok($$ select * from notification_jobs $$, '42501', null, 'Notification jobs have no client grant');
select throws_ok(
  $$ select issue_clinic_invitation('10000000-0000-4000-8000-000000000001', 'probe@example.invalid', 'staff') $$,
  '42501', null, 'Patient cannot invite a clinic staff member'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
select is(
  (select id from patients), '30000000-0000-4000-8000-000000000003'::uuid,
  'Patient B can see only the Clinic B record they own'
);
select is((select count(*) from storage.objects), 1::bigint, 'Patient B sees only their private object');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*) from patients), 3::bigint, 'Staff A sees the three patients in Clinic A');
select is(
  (select count(*) from patients where clinic_id = '10000000-0000-4000-8000-000000000002'),
  0::bigint, 'Staff A cannot read Clinic B patients'
);
select is((select count(*) from profiles), 4::bigint, 'Staff A can read profiles of Clinic A members');
select is((select count(*) from tasks), 3::bigint, 'Staff A sees the manual and two intake tasks in Clinic A only');
select is((select count(*) from storage.objects), 3::bigint, 'Staff A sees Clinic A patient objects');
select throws_ok(
  $$ update patients set name = 'Unauthorized'
     where clinic_id = '10000000-0000-4000-8000-000000000002' $$,
  '42501', null, 'Staff cannot write from another clinic'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000005';
select is((select count(*) from patients), 2::bigint, 'Staff B sees only the two patients in Clinic B');
select is((select count(*) from storage.objects), 2::bigint, 'Staff B sees only Clinic B patient objects');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000003';
select is((select count(*) from clinics), 1::bigint, 'Admin A is authorized only in Clinic A');
select is((select count(*) from knowledge_documents where title like 'Fictional %'), 2::bigint, 'Admin A sees Clinic A drafts and published policies');
select throws_ok(
  $$ select issue_clinic_invitation('10000000-0000-4000-8000-000000000002', 'probe@example.invalid', 'staff') $$,
  '42501', null, 'Admin A cannot invite a Clinic B staff member'
);
select throws_ok($$ delete from audit_logs $$, '42501', null, 'Admin cannot delete audit rows directly');

select set_config(
  'test.invitation_id',
  issue_clinic_invitation(
    '10000000-0000-4000-8000-000000000001', 'authorization-probe@example.invalid', 'staff'
  )::text,
  true
) as issued_id \gset

select is((select count(*) from clinic_invitations), 1::bigint, 'Admin A sees their clinic invitation');
select is(
  (select action from audit_logs where entity_id = current_setting('test.invitation_id')::uuid), 'clinic_invitation_issued', 'Issuing an invitation records audit metadata'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
select is((select count(*) from clinic_invitations), 0::bigint, 'Another clinic patient cannot list invitations');
select throws_ok(
  $$ select accept_clinic_invitation(current_setting('test.invitation_id')::uuid) $$,
  '42501', null, 'An invitation cannot be accepted by a different email'
);

set local request.jwt.claim.sub = '21000000-0000-4000-8000-000000000001';
select is(
  accept_clinic_invitation(current_setting('test.invitation_id')::uuid),
  '10000000-0000-4000-8000-000000000001'::uuid,
  'The invited verified account can accept the same-clinic invitation'
);
select is((select role::text from clinic_memberships), 'staff', 'Accepting the invitation grants the selected role');
select throws_ok(
  $$ select accept_clinic_invitation(current_setting('test.invitation_id')::uuid) $$,
  '42501', null, 'An accepted invitation cannot be replayed'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000003';
select is(
  (select actor_id from audit_logs where action = 'clinic_membership_granted'),
  '20000000-0000-4000-8000-000000000003'::uuid,
  'Role-grant audit metadata identifies the authorizing administrator'
);
select is((select count(*) from audit_logs where clinic_id = '10000000-0000-4000-8000-000000000001'
  and action not like 'knowledge.%'), 2::bigint, 'Clinic A admin sees one issuance and one role grant');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000006';
select is((select count(*) from audit_logs where clinic_id = '10000000-0000-4000-8000-000000000001'),
  0::bigint, 'Clinic B administrator cannot see Clinic A audit trails');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000007';
select is((select count(*) from clinics), 0::bigint, 'Account without membership cannot see clinic records');
select is((select count(*) from patients), 0::bigint, 'Account without membership cannot see patients');

reset role;
select * from finish();
rollback;
