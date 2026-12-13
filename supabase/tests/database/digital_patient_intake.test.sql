begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

\set harbor '10000000-0000-4000-8000-000000000001'
\set mesa '10000000-0000-4000-8000-000000000002'
\set visit '70000000-0000-4000-8000-000000000001'
\set other_visit '70000000-0000-4000-8000-000000000002'
\set fixture '{"fullName":"Fictional Juniper","birthDate":"1992-05-18","email":"juniper@example.invalid","phone":"202-555-0100","visitReason":"Fictional routine visit","dentalHistory":"Fictional exam","emergencyName":"Fictional Cypress","emergencyRelationship":"Sibling","emergencyPhone":"202-555-0101","accurate":true,"fictional":true}'

-- Give the seeded unassigned account a separate patient membership in the same clinic.
insert into clinic_memberships (clinic_id, user_id, role)
values (:'harbor', '20000000-0000-4000-8000-000000000007', 'patient');

create function pg_temp.reject_intake_audit() returns trigger language plpgsql as $$
begin
  if new.action = 'intake_submitted'
    and current_setting('dentalflow.test_intake_audit_failure', true) = 'on' then
    raise exception using errcode = 'P0001', message = 'Simulated intake audit failure';
  end if;
  return new;
end;
$$;
create trigger test_intake_audit_failure before insert on audit_logs
for each row execute function pg_temp.reject_intake_audit();

set local role anon;
select throws_ok('select * from latest_intake_forms', '42501', null, 'Anonymous view access is denied');
select throws_ok(
  format('select write_patient_intake(%L, %L, %L)', :'harbor', :'visit', 'create'),
  '42501', null, 'Anonymous users cannot invoke intake mutations'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok('insert into intake_forms default values', '42501', null, 'Direct insert is denied');
select throws_ok('update intake_forms set status = ''approved''', '42501', null, 'Direct update is denied');
select throws_ok('delete from intake_forms', '42501', null, 'Direct delete is denied');
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, null, null, %L)', :'harbor', :'other_visit', 'create', '{}'),
  'P0002', null, 'Same-clinic patient cannot use another appointment'
);
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, null, null, %L)', :'mesa', :'visit', 'create', '{}'),
  '42501', null, 'Patient cannot create an intake in another clinic'
);
select write_patient_intake(:'harbor', :'visit', 'create', input_data => '{}') as first_form \gset
select is(write_patient_intake(:'harbor', :'visit', 'create', input_data => '{}'),
  :'first_form'::uuid, 'Duplicate create returns the existing draft');
select is((select status::text from intake_forms where id = :'first_form'), 'draft', 'Patient owns an incomplete draft');
select is(change_appointment(:'harbor', :'visit', 'reschedule', '2030-03-12 14:15Z'),
  :'visit'::uuid, 'Patient can reschedule an appointment with a draft');
select is((select appointment_id from intake_forms where id = :'first_form'), :'visit'::uuid,
  'Rescheduling preserves the existing intake link');
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1)', :'harbor', :'visit', 'submit', :'first_form'),
  '22023', null, 'Direct workflow RPC cannot submit incomplete fields'
);
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1, %L)',
    :'harbor', :'visit', 'save', :'first_form', '{"birthDate":"2024-02-30","status":"approved"}'),
  '22023', null, 'Direct workflow RPC rejects invalid and protected fields'
);
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1, %L)',
    :'harbor', :'visit', 'save', :'first_form', '{"birthDate":"9999-01-01"}'),
  '22023', null, 'Direct workflow RPC rejects a future birth date'
);
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1, %L)',
    :'harbor', :'visit', 'save', :'first_form', '{"email":"fic..tion@example.invalid"}'),
  '22023', null, 'Direct workflow RPC independently validates email format'
);
select throws_ok(
  format('select review_patient_intake(%L, %L, 1, %L)', :'harbor', :'first_form', 'approve'),
  '42501', null, 'Patient cannot perform staff-only review'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*) from intake_forms where id = :'first_form'), 0::bigint, 'Staff cannot see unsubmitted drafts');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000007';
select is((select count(*) from latest_intake_forms where id = :'first_form'), 0::bigint, 'Same-clinic unrelated patient cannot see the draft');
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1, %L)', :'harbor', :'visit', 'save', :'first_form', '{}'),
  'P0002', null, 'Same-clinic unrelated patient cannot update the draft'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is(write_patient_intake(:'harbor', :'visit', 'save', :'first_form', 1, :'fixture'),
  :'first_form'::uuid, 'Draft save writes the complete fixture');
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1, %L)', :'harbor', :'visit', 'save', :'first_form', '{}'),
  '40001', null, 'A stale revision cannot overwrite the saved form'
);
set local dentalflow.test_intake_audit_failure = 'on';
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 2)', :'harbor', :'visit', 'submit', :'first_form'),
  'P0001', null, 'A failure while recording the audit event rolls back submission'
);
set local dentalflow.test_intake_audit_failure = 'off';
select is((select status::text from intake_forms where id = :'first_form'), 'draft',
  'Audit failure leaves the draft status unchanged');
reset role;
select is((select count(*) from tasks where intake_form_id = :'first_form'), 0::bigint,
  'Audit failure leaves no orphan task');
set local role authenticated;
select is(write_patient_intake(:'harbor', :'visit', 'submit', :'first_form', 2),
  :'first_form'::uuid, 'Valid draft submits with its current revision');
select is(write_patient_intake(:'harbor', :'visit', 'submit', :'first_form', 2),
  :'first_form'::uuid, 'A repeated submission returns the same form');
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 2, %L)', :'harbor', :'visit', 'save', :'first_form', '{}'),
  '40001', null, 'Submitted form rejects edits'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000005';
select is((select count(*) from latest_intake_forms where id = :'first_form'), 0::bigint, 'Cross-clinic staff cannot read the queue row');
select throws_ok(
  format('select review_patient_intake(%L, %L, 2, %L)', :'harbor', :'first_form', 'approve'),
  '42501', null, 'Cross-clinic staff cannot review the form'
);
select throws_ok(
  format('select review_patient_intake(%L, %L, 2, %L)', :'mesa', :'first_form', 'approve'),
  'P0002', null, 'Changing the clinic ID does not expose the foreign intake'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*) from tasks where intake_form_id = :'first_form'), 1::bigint, 'Repeated submit produces one review task');
select is((select category || ':' || priority from tasks where intake_form_id = :'first_form'),
  'intake_review:normal', 'The same-clinic intake review has normal priority');
select is((select status::text from tasks where source_key = 'incomplete:' || :'visit'),
  'completed', 'Submission closes the incomplete intake task');
select is((select status::text from latest_intake_forms where id = :'first_form'), 'submitted', 'Staff see the submitted form');
select is(review_patient_intake(:'harbor', :'first_form', 2, 'start_review'),
  :'first_form'::uuid, 'Staff can start review');
select throws_ok(
  format('select review_patient_intake(%L, %L, 2, %L)', :'harbor', :'first_form', 'approve'),
  '40001', null, 'Staff review uses optimistic concurrency'
);
select throws_ok(
  format('select review_patient_intake(%L, %L, 3, %L)', :'harbor', :'first_form', 'request_changes'),
  '22023', null, 'Correction requests need a message'
);
select throws_ok(
  format('select review_patient_intake(%L, %L, 3, %L, %L)', :'harbor', :'first_form', 'request_changes',
    chr(10) || chr(9)),
  '22023', null, 'Whitespace-only messages cannot create a correction request'
);
select is(review_patient_intake(:'harbor', :'first_form', 3, 'request_changes',
  'Update the fictional visit reason', 'Fictional internal note'),
  :'first_form'::uuid, 'Staff can send a correction request and keep a private note');
select is((select note from intake_review_notes where intake_form_id = :'first_form'),
  'Fictional internal note', 'Staff can read their clinic note');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select count(*) from intake_review_notes), 0::bigint, 'Patient cannot read private notes directly');
select is((select correction_request from intake_forms where id = :'first_form'),
  'Update the fictional visit reason', 'Patient sees the correction request');
select write_patient_intake(:'harbor', :'visit', 'save', :'first_form', 4,
  :'fixture'::jsonb || '{"visitReason":"Corrected fictional reason"}') as second_form \gset
select is((select version from intake_forms where id = :'second_form'), 2, 'Correction forks version two');
select is((select form_data from intake_forms where id = :'first_form'), :'fixture'::jsonb,
  'Version one retains its original JSONB');
select is(write_patient_intake(:'harbor', :'visit', 'submit', :'second_form', 1),
  :'second_form'::uuid, 'Patient resubmits the correction draft');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000003';
select is(review_patient_intake(:'harbor', :'second_form', 1, 'approve'),
  :'second_form'::uuid, 'Same-clinic admin can approve');
select is((select id from latest_intake_forms where appointment_id = :'visit'), :'second_form'::uuid,
  'Queue selects the new version before status filters');
select is((select count(*) from tasks where intake_form_id in (:'first_form', :'second_form')
  and status = 'completed'), 2::bigint, 'Each reviewed submission closes only its own task');
select throws_ok(
  format('select review_patient_intake(%L, %L, 2, %L)', :'harbor', :'second_form', 'start_review'),
  '40001', null, 'An approved intake cannot return to review'
);

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 2, %L)', :'harbor', :'visit', 'save', :'second_form', :'fixture'),
  '40001', null, 'Approved intake rejects patient writes'
);

\set mesa_visit '70000000-0000-4000-8000-000000000003'
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
select write_patient_intake(:'mesa', :'mesa_visit', 'create', input_data => :'fixture') as closed_form \gset
select is(change_appointment(:'mesa', :'mesa_visit', 'cancel'), :'mesa_visit'::uuid,
  'Patient can cancel an appointment with a saved draft');
select is((select status::text from intake_forms where id = :'closed_form'), 'draft',
  'Cancellation keeps the existing draft readable');
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1)', :'mesa', :'mesa_visit', 'submit', :'closed_form'),
  '40001', null, 'A cancelled appointment cannot submit its draft'
);
select throws_ok(
  format('select write_patient_intake(%L, %L, %L, %L, 1, %L)',
    :'mesa', :'mesa_visit', 'save', :'closed_form', '{}'),
  '40001', null, 'A cancelled appointment cannot edit its draft'
);

reset role;
select is((select count(*) from audit_logs where entity_id in (:'first_form', :'second_form')
  and action in ('intake_submitted', 'intake_under_review', 'intake_changes_requested', 'intake_approved')),
  5::bigint, 'Only one audit event per submission or successful review transition');
select ok(not exists (
  select 1 from audit_logs where entity_id in (:'first_form', :'second_form')
  and to_jsonb(audit_logs)::text ~ 'Fictional internal note|Update the fictional visit reason|juniper'
), 'Audit rows contain metadata only');
select throws_ok(
  format('insert into intake_forms(clinic_id, appointment_id, patient_id, version) values (%L, %L, %L, 3)',
    :'harbor', :'visit', '30000000-0000-4000-8000-000000000002'),
  '23503', null, 'Composite key requires the appointment patient'
);
select * from finish();
rollback;
