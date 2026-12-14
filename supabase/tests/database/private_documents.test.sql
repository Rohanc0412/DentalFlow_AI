begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

select is((select count(*) from storage.buckets where id in ('patient-documents', 'clinic-knowledge')
  and not public and file_size_limit = 10485760), 2::bigint, 'Both capped buckets are private');
select is((select allowed_mime_types from storage.buckets where id = 'patient-documents'),
  array['application/pdf', 'image/png', 'image/jpeg', 'text/plain'], 'Patient bucket MIME allowlist');
select is((select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
  and policyname = 'patient_document_objects_read' and cmd = 'SELECT'), 1::bigint, 'Scoped Storage listing policy installed');
select ok(not has_function_privilege('anon', 'public.authorize_document_download(uuid,uuid)', 'execute'),
  'Anonymous users cannot request document links');
select ok(not has_function_privilege('authenticated', 'public.claim_document_job(integer,uuid)', 'execute'),
  'Client roles cannot claim jobs');
select ok(not has_function_privilege('authenticated', 'public.finish_document_job(uuid,integer,text,integer)', 'execute'),
  'Client roles cannot settle jobs');
select ok(not has_table_privilege('authenticated', 'public.documents', 'update'),
  'Clients cannot change document status');
select ok(not has_function_privilege('authenticated',
  'public.reserve_document_upload(uuid,uuid,uuid,text,text,integer,text)', 'execute'),
  'Direct database callers cannot reserve uploads');
select ok(not has_function_privilege('authenticated', 'public.purge_deleted_document(uuid)', 'execute'),
  'Clients cannot purge document metadata');
select ok(not has_function_privilege('authenticated', 'public.document_cleanup_batch(uuid)', 'execute'),
  'Clients cannot claim recovery work');

set local role service_role;
select throws_ok(
  $$ select * from reserve_document_upload(
    '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001',
    '91000000-0000-4000-8000-000000000001', 'fixture.txt', 'text/plain', 6, repeat('a', 64)
  ) $$, '42501', 'Access denied', 'Reserve rejects a mismatched owner and clinic'
);
select set_config('test.doc', document_id::text, true)
from reserve_document_upload(
  '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000001', 'fixture.txt', 'text/plain', 6, repeat('a', 64)
);
select is((select storage_path from documents where id = current_setting('test.doc')::uuid),
  '10000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/'
  || current_setting('test.doc') || '.txt', 'Reservation generates its own scoped path');
select is((select count(*) from document_jobs), 0::bigint, 'Reservation does not publish a job');
select throws_ok(
  $$ select finalize_document_upload(current_setting('test.doc')::uuid,
    '20000000-0000-4000-8000-000000000001') $$,
  'P0002', 'Object unavailable', 'Finalize refuses to publish missing storage'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select count(*) from documents), 0::bigint, 'Owner cannot see unfinalized metadata');
reset role;

-- The real Storage upload and compensation paths run in Chromium against Storage HTTP.
insert into storage.objects (bucket_id, name, metadata)
select 'patient-documents', storage_path, '{"size":6,"mimetype":"text/plain"}'::jsonb
from documents where id = current_setting('test.doc')::uuid;

insert into document_jobs (clinic_id, document_id, idempotency_key)
select clinic_id, id, 'forced-conflict' from documents where id = current_setting('test.doc')::uuid;
select throws_ok(
  $$ select finalize_document_upload(current_setting('test.doc')::uuid,
    '20000000-0000-4000-8000-000000000001') $$,
  '23505', null, 'Job insert failure rolls back publication'
);
select is((select storage_state from documents where id = current_setting('test.doc')::uuid),
  'uploading', 'Object remains tracked for recovery after job insert failure');
delete from document_jobs where idempotency_key = 'forced-conflict';

set local role service_role;
select is(finalize_document_upload(current_setting('test.doc')::uuid,
  '20000000-0000-4000-8000-000000000001'), current_setting('test.doc')::uuid, 'Finalize publishes the document');
select is(finalize_document_upload(current_setting('test.doc')::uuid,
  '20000000-0000-4000-8000-000000000001'), current_setting('test.doc')::uuid, 'Duplicate finalize is idempotent');
select is((select count(*) from document_jobs), 1::bigint, 'Only one durable job exists');
select is((select idempotency_key from document_jobs), 'document:' || current_setting('test.doc'), 'Stable job key');
select ok((select already_uploaded from reserve_document_upload(
  '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000001', 'fixture.txt', 'text/plain', 6, repeat('a',64)
)), 'An identical upload key resolves to the finalized document');
select throws_ok(
  $$ select * from reserve_document_upload(
    '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    '91000000-0000-4000-8000-000000000001', 'fixture.txt', 'text/plain', 6, repeat('b', 64)
  ) $$, '23505', 'Upload state conflict', 'An upload key cannot identify different bytes'
);

select is((select attempt from claim_document_job(30)), 1, 'Claim increments attempts');
select ok((select lease_expires_at > clock_timestamp() + interval '25 seconds' from document_jobs),
  'Claim installs a bounded lease');
select is((select count(*) from claim_document_job()), 0::bigint, 'Active lease cannot be claimed again');
update document_jobs set lease_expires_at = clock_timestamp() - interval '1 second';
select is((select attempt from claim_document_job(30)), 2, 'An expired lease is recoverable');
select is((select finish_document_job(id, 1, 'success') from document_jobs), false, 'Prior attempt is fenced');
select ok((select finish_document_job(id, 2, 'temporary', 10) from document_jobs), 'Temporary failure schedules a retry');
select ok((select next_attempt_at > clock_timestamp() + interval '15 seconds' from document_jobs),
  'Second attempt uses exponential backoff');
select is((select count(*) from claim_document_job()), 0::bigint, 'A job before its due time cannot be claimed');
update document_jobs set next_attempt_at = now() - interval '1 second';
select is((select attempt from claim_document_job(30)), 3, 'The final automatic attempt can be claimed when due');
update document_jobs set lease_expires_at = clock_timestamp() - interval '1 second';
select is((select count(*) from claim_document_job()), 0::bigint, 'Expired final attempt cannot be reclaimed');
select is((select status::text || ':' || failure_code from document_jobs), 'failed:lease_expired', 'Expired final attempt becomes failed');
select is((select processing_status::text from documents), 'failed', 'Document reflects job exhaustion');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok(
  $$ select retry_document_job('10000000-0000-4000-8000-000000000001', current_setting('test.doc')::uuid) $$,
  '42501', 'Access denied', 'Patient cannot retry a job'
);
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000005';
select throws_ok(
  $$ select authorize_document_download('10000000-0000-4000-8000-000000000001', current_setting('test.doc')::uuid) $$,
  'P0002', 'Document unavailable', 'Staff outside the clinic cannot obtain an object path'
);
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select lives_ok(
  $$ select retry_document_job('10000000-0000-4000-8000-000000000001', current_setting('test.doc')::uuid) $$,
  'Same-clinic staff can queue one manual retry'
);
select lives_ok(
  $$ select authorize_document_download('10000000-0000-4000-8000-000000000001', current_setting('test.doc')::uuid) $$,
  'Same-clinic staff can authorize a download'
);
select throws_ok(
  $$ select request_document_deletion('10000000-0000-4000-8000-000000000001', current_setting('test.doc')::uuid) $$,
  'P0002', 'Document unavailable', 'Staff cannot delete patient files'
);
reset role;

set local role service_role;
select is((select attempt from claim_document_job(30)), 4, 'Manual retry adds at most one attempt');
select ok((select finish_document_job(id, 4, 'success') from document_jobs), 'Mock completion settles the job');
select is((select processing_status::text from documents), 'review_required', 'Mock completion makes original ready for review');
select is((select count(*) from ai_extractions), 0::bigint, 'Mock completion writes no extraction rows');
select is((select count(*) from claim_document_job()), 0::bigint, 'Completed jobs cannot be reclaimed');
select is((select count(*) from document_jobs), 1::bigint, 'Manual retry reused the original job');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok(
  $$ select request_document_deletion('10000000-0000-4000-8000-000000000001', current_setting('test.doc')::uuid) $$,
  '23505', 'Document cannot be deleted', 'Owner cannot delete a completed document'
);
reset role;

select is((select count(*) from audit_logs
  where entity_id = current_setting('test.doc')::uuid and action in (
    'document.upload_started', 'document.uploaded', 'document.download_authorized', 'document.retry_requested'
  )), 4::bigint, 'Upload, authorization and retry create metadata-only audit events');

insert into documents (id, clinic_id, patient_id, storage_path, content_type)
values ('99000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001', 'bounded-rollback-fixture.txt', 'text/plain');
insert into document_jobs (clinic_id, document_id, idempotency_key, max_attempts)
values ('10000000-0000-4000-8000-000000000001', '99000000-0000-4000-8000-000000000001',
  'bounded-rollback-fixture', 1);
select is((select attempt from claim_document_job(30, '99000000-0000-4000-8000-000000000001')),
  1, 'A job respects its configured attempt limit');
select ok((select finish_document_job(id, 1, 'temporary') from document_jobs
  where idempotency_key = 'bounded-rollback-fixture'), 'Final temporary result settles the job');
select is((select status::text || ':' || failure_code from document_jobs
  where idempotency_key = 'bounded-rollback-fixture'), 'failed:temporary', 'Final temporary failure is terminal');
select is((select processing_status::text from documents
  where id = '99000000-0000-4000-8000-000000000001'), 'failed', 'Terminal temporary failure updates the document');

select * from finish();
rollback;
