begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

select ok(not has_function_privilege('authenticated',
  'public.settle_document_extraction(uuid,integer,text,text,jsonb)', 'execute'),
  'Client roles cannot complete jobs');
select ok(not has_function_privilege('authenticated',
  'public.review_document_extraction(uuid,uuid,uuid,integer,text,jsonb,text)', 'execute'),
  'Direct authenticated calls cannot bypass Nitro validation or choose a reviewer');
select ok(not has_table_privilege('authenticated', 'public.ai_extractions', 'update'),
  'Clients cannot overwrite original or verified data');
select ok(not has_table_privilege('authenticated', 'public.extraction_usage', 'select'),
  'Provider operational budget is server-only');
select ok(not has_table_privilege('anon', 'public.extraction_reviews', 'select'),
  'Review history is private');

insert into documents (id, clinic_id, patient_id, storage_path, content_type)
values (
  '90000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001', 'fictional-pgtap.txt', 'text/plain'
);
insert into document_jobs (id, clinic_id, document_id, idempotency_key)
values (
  '90000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
  '90000000-0000-4000-8000-000000000001', 'fictional-extraction-pgtap'
);
select set_config('test.extraction_doc', '90000000-0000-4000-8000-000000000001', true);
select set_config('test.extraction_job', '90000000-0000-4000-8000-000000000002', true);
select set_config('test.extraction_clinic', '10000000-0000-4000-8000-000000000001', true);
select set_config('test.extraction_result',
  '{"original":{"patientName":"Avery Example"},"provider":"mock","model":"test","promptVersion":"v1",
    "schemaVersion":"v1","processingMs":10,"fallback":false,"flags":{}}', true);
select set_config('test.extraction_correction',
  '{"patientName":"Avery Fictional","reasonForVisit":"Fictional administrative test"}', true);

set local role service_role;
select is((select attempt from claim_document_job(60, current_setting('test.extraction_doc')::uuid)),
  1, 'Claim takes the existing pending job');
select ok(reserve_extraction_usage(current_setting('test.extraction_job')::uuid, 1, 'openai', 'test',
  false, 10, 25, 30, 6, 4) is not null, 'A live lease can reserve provider budget');
select is(reserve_extraction_usage(current_setting('test.extraction_job')::uuid, 1, 'openai', 'test',
  false, 20, 25, 30, 6, 4), null::uuid, 'The per-job budget denies overspend');
select is(reserve_extraction_usage(current_setting('test.extraction_job')::uuid, 1, 'openai', 'test',
  false, 10, 30, 15, 6, 4), null::uuid, 'The application budget counts prior reservations');
select is(reserve_extraction_usage(current_setting('test.extraction_job')::uuid, 1, 'openai', 'test',
  false, 10, 30, 30, 6, 1), null::uuid, 'Clinic quota counts earlier calls');
select is(reserve_extraction_usage(current_setting('test.extraction_job')::uuid, 1, 'openai', 'test',
  false, 10, 30, 30, 1, 4), null::uuid, 'Job call limit counts earlier calls');

select ok(settle_document_extraction(current_setting('test.extraction_job')::uuid, 1,
  'temporary', 'timeout'), 'Timeout remains retryable');
select is((select status || ':' || failure_code from document_jobs where id = current_setting('test.extraction_job')::uuid),
  'pending:timeout', 'Timeout is recorded without saving an extraction');
select is((select count(*) from claim_document_job(60, current_setting('test.extraction_doc')::uuid)),
  0::bigint, 'A retry cannot run early');
update document_jobs set next_attempt_at = now() - interval '1 second'
where id = current_setting('test.extraction_job')::uuid;
select is((select attempt from claim_document_job(60, current_setting('test.extraction_doc')::uuid)),
  2, 'The existing job can be reclaimed when due');
select is(settle_document_extraction(current_setting('test.extraction_job')::uuid, 1, 'success',
  null, current_setting('test.extraction_result')::jsonb), false, 'A prior claim cannot persist a result');
select throws_ok(
  $$ select settle_document_extraction(current_setting('test.extraction_job')::uuid, 2, 'success', null, '{}'::jsonb) $$,
  '23502', null, 'An invalid extraction rolls back job settlement');
select is((select status::text from document_jobs where id = current_setting('test.extraction_job')::uuid),
  'processing', 'Failed persistence preserves the active lease');
select ok(settle_document_extraction(current_setting('test.extraction_job')::uuid, 2, 'success', null,
  current_setting('test.extraction_result')::jsonb), 'A valid extraction and task commit with the job');
select is(settle_document_extraction(current_setting('test.extraction_job')::uuid, 2, 'success', null,
  current_setting('test.extraction_result')::jsonb), false, 'Duplicate settlement is fenced');
select is((select count(*) from tasks where extraction_id is not null), 1::bigint, 'Exactly one review task exists');

select throws_ok(
  $$ select review_document_extraction(current_setting('test.extraction_clinic')::uuid,
    current_setting('test.extraction_doc')::uuid, '20000000-0000-4000-8000-000000000005',
    0, 'approve', current_setting('test.extraction_correction')::jsonb, '') $$,
  '42501', 'Access denied', 'Cross-clinic reviewers are rejected at the database boundary');
select lives_ok(
  $$ select review_document_extraction(current_setting('test.extraction_clinic')::uuid,
    current_setting('test.extraction_doc')::uuid, '20000000-0000-4000-8000-000000000002',
    0, 'request_changes', current_setting('test.extraction_correction')::jsonb, 'Clarify the reason') $$,
  'Staff can request clarification');
select is((select status::text from tasks where extraction_id is not null), 'open',
  'Clarification keeps the task open');
select throws_ok(
  $$ select review_document_extraction(current_setting('test.extraction_clinic')::uuid,
    current_setting('test.extraction_doc')::uuid, '20000000-0000-4000-8000-000000000002',
    0, 'approve', current_setting('test.extraction_correction')::jsonb, '') $$,
  '23505', 'Extraction review changed', 'A stale reviewer cannot overwrite changes');
select lives_ok(
  $$ select review_document_extraction(current_setting('test.extraction_clinic')::uuid,
    current_setting('test.extraction_doc')::uuid, '20000000-0000-4000-8000-000000000002',
    1, 'save', current_setting('test.extraction_correction')::jsonb, '') $$,
  'Staff can save a correction while clarification remains open');
select is((select review_status::text || ':' || (verified_correction ->> 'patientName')
  from ai_extractions), 'changes_requested:Avery Fictional', 'Saving does not approve the extraction');
select lives_ok(
  $$ select review_document_extraction(current_setting('test.extraction_clinic')::uuid,
    current_setting('test.extraction_doc')::uuid, '20000000-0000-4000-8000-000000000002',
    2, 'reject', current_setting('test.extraction_correction')::jsonb, 'Document is unsuitable') $$,
  'Staff can reject after clarification');
select is((select status::text from tasks where extraction_id is not null), 'cancelled',
  'Rejection closes the task');
select is((select original_result ->> 'patientName' from ai_extractions), 'Avery Example',
  'Review preserves original provider output');

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select count(*) from ai_extractions), 0::bigint, 'Patient cannot read private AI output');
select is((select count(*) from extraction_reviews), 0::bigint, 'Patient cannot read review notes');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000005';
select is((select count(*) from ai_extractions), 0::bigint, 'Other-clinic staff cannot read AI output');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*) from extraction_reviews), 3::bigint, 'Same-clinic staff can read review history');
reset role;

select * from finish();
rollback;
