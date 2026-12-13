begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

select ok(exists(select from pg_extension where extname = 'vector'), 'pgvector installed');
select is((select format_type(atttypid, atttypmod) from pg_attribute
  where attrelid = 'public.knowledge_chunks'::regclass and attname = 'embedding'),
  'vector(1536)', 'Chunk embedding typmod is 1536');
select has_index('public', 'knowledge_chunks', 'knowledge_chunks_search_terms_idx', 'GIN search index exists');
select is((select count(*) from knowledge_documents where id::text like '81000000-0000-4000-8000-000000000%'),
  30::bigint, 'Thirty fictional articles are seeded');
select is((select count(*) from knowledge_documents where published and ingestion_status <> 'ready'), 0::bigint, 'Published articles must be indexed');

insert into knowledge_documents (id, clinic_id, title, content) values
  ('81100000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Harbor Test','Fictional Cedar PPO accepted.'),
  ('81100000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Mesa Test','Fictional Cinder PPO accepted.');

create function pg_temp.test_embedding(first real, second real) returns vector language sql as $$
  select (array[first, second] || array_fill(0::real, array[1534]))::vector;
$$;
create function pg_temp.test_chunks(source text, embedding vector) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'position', 0, 'content', source, 'heading', 'Insurance', 'hash', 'fixture',
    'tokens', 6, 'embedding', embedding::text
  ));
$$;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','create',
 '81100000-0000-4000-8000-000000000001',1,'Patient','General','Draft') $$,
 '42501', null, 'Patients cannot create articles through the management RPC');
select throws_ok($$ select * from assistant_usage $$, '42501', null, 'Usage data is not client-readable');
select throws_ok($$ update knowledge_chunks set text = 'Mutation' $$, '42501', null, 'Direct chunk writes denied');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000005';
select throws_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','publish',
 '81100000-0000-4000-8000-000000000001',1,'','','') $$,
 '42501', null, 'Other-clinic staff cannot manage Harbor policies');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select lives_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','create',
 '81100000-0000-4000-8000-000000000001',1,'New staff draft','General','Draft policy') $$,
 'Same-clinic staff can create an article');
select throws_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','publish',
 '81100000-0000-4000-8000-000000000001',1,'','','') $$,
 '40001', null, 'Publication before indexing is blocked');
select throws_ok($$ select claim_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',1,'20000000-0000-4000-8000-000000000002','mock') $$,
 '42501', null, 'Authenticated client cannot invoke worker claims');
reset role;

select set_config('test.lease', claim_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',1,'20000000-0000-4000-8000-000000000002','mock')->>'lease',true);
select throws_ok($$ select claim_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',1,'20000000-0000-4000-8000-000000000002','mock') $$,
 '40001', null, 'Concurrent claim refused');
select throws_ok($$ select settle_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',current_setting('test.lease')::uuid,'mock',
 pg_temp.test_chunks('Fictional Cedar PPO accepted.', '[1,2]'::vector)) $$,
 '22000', null, 'Invalid vector dimension rejected atomically');
select ok(settle_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',current_setting('test.lease')::uuid,'mock',null),
 'Failed ingestion can be settled');
select is((select count(*) from knowledge_chunks where document_id = '81100000-0000-4000-8000-000000000001'),
 0::bigint, 'A failed ingestion has no partial chunks');
select set_config('test.lease', claim_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',1,'20000000-0000-4000-8000-000000000002','mock')->>'lease',true);
select ok(settle_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',current_setting('test.lease')::uuid,'mock',
 pg_temp.test_chunks('Fictional Cedar PPO accepted.', pg_temp.test_embedding(1, 0))), 'Retry indexes valid chunks');
select is((select vector_dims(embedding) from knowledge_chunks where document_id = '81100000-0000-4000-8000-000000000001'),
 1536, 'Persisted embedding has 1536 dimensions');
select is((select section_metadata->>'heading' from knowledge_chunks where document_id = '81100000-0000-4000-8000-000000000001'),
 'Insurance', 'Section heading is preserved');
select ok(not settle_knowledge_ingestion('10000000-0000-4000-8000-000000000001',
 '81100000-0000-4000-8000-000000000001',current_setting('test.lease')::uuid,'mock',null),
 'Duplicate settlement is fenced');

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select count(*) from search_knowledge_keywords('10000000-0000-4000-8000-000000000001','mock','Cedar PPO',8)),
 0::bigint, 'Even successfully indexed drafts are hidden');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select lives_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','publish',
 '81100000-0000-4000-8000-000000000001',1,'','','') $$, 'Staff publish ready article');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select document_id from search_knowledge_keywords('10000000-0000-4000-8000-000000000001','mock','Cedar PPO',8)),
 '81100000-0000-4000-8000-000000000001'::uuid, 'Exact term retrieves the authorized source');
select is((select score from search_knowledge('10000000-0000-4000-8000-000000000001','mock',pg_temp.test_embedding(1,0),1)),
 1::double precision, 'Cosine vector search returns the identical vector first');
select is((select count(*) from search_knowledge('10000000-0000-4000-8000-000000000001','other',pg_temp.test_embedding(1,0),1)),
 0::bigint, 'Incompatible models are excluded');
select is((select count(*) from search_knowledge_keywords('10000000-0000-4000-8000-000000000002','mock','Cinder PPO',8)),
 0::bigint, 'Cross-clinic keyword search is empty');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
select is((select count(*) from search_knowledge('10000000-0000-4000-8000-000000000001','mock',pg_temp.test_embedding(1,0),8)),
 0::bigint, 'Mesa patient cannot vector-search published Harbor policies');
select is((select count(*) from knowledge_chunks where document_id = '81100000-0000-4000-8000-000000000001'),
 0::bigint, 'Direct citation reads are isolated');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select lives_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','edit',
 '81100000-0000-4000-8000-000000000001',1,'Harbor Test','insurance','Fictional Birch PPO accepted.') $$,
 'Editing creates a new version and withdraws the old one');
select is((select count(*) from knowledge_chunks where document_id = '81100000-0000-4000-8000-000000000001'),
 0::bigint, 'An old version is invisible even to staff via citation reads');
select throws_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','publish',
 '81100000-0000-4000-8000-000000000001',1,'','','') $$,
 '40001', null, 'Stale writes are rejected');
select lives_ok($$ select manage_knowledge_document('10000000-0000-4000-8000-000000000001','archive',
 '81100000-0000-4000-8000-000000000001',2,'','','') $$, 'Staff can archive superseded policies');
reset role;
select is((select count(*) from knowledge_documents where id = '81100000-0000-4000-8000-000000000001' and archived),
 1::bigint, 'Archive status persisted');

select ok(reserve_assistant_usage('10000000-0000-4000-8000-000000000001',
 '20000000-0000-4000-8000-000000000001','chat',1,0,100) is not null, 'First request reserves quota');
select ok(reserve_assistant_usage('10000000-0000-4000-8000-000000000001',
 '20000000-0000-4000-8000-000000000001','chat',1,0,100) is null, 'Per-user rate limit enforced');
select ok(reserve_assistant_usage('10000000-0000-4000-8000-000000000001',
 '20000000-0000-4000-8000-000000000002','ingest',10,101,100) is null, 'Daily paid budget enforced');

select * from finish();
rollback;
