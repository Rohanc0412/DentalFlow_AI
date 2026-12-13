begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(7);

select ok(
  not has_function_privilege('anon', 'public.consume_api_rate_limit(text)', 'execute'),
  'anonymous role cannot consume an application quota'
);
select ok(
  not has_table_privilege('authenticated', 'private.api_rate_limits', 'UPDATE'),
  'authenticated users cannot directly modify counters'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select results_eq(
  $$ select count(*) filter (where delay = 0), count(*) filter (where delay between 1 and 60)
    from (select public.consume_api_rate_limit('document_retry') as delay from generate_series(1, 11)) calls $$,
  $$ values (10::bigint, 1::bigint) $$,
  'the first ten requests are accepted and the next returns a bounded delay'
);
select is(public.consume_api_rate_limit('analytics'), 0, 'quotas are independent by scope');
select throws_ok(
  $$ select public.consume_api_rate_limit('arbitrary_scope') $$,
  '22023', 'Invalid request scope', 'unrecognized scope cannot create a counter'
);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000004', true);
select is(public.consume_api_rate_limit('document_retry'), 0, 'another user owns a separate quota');
reset role;
update private.api_rate_limits
set window_start = date_trunc('minute', statement_timestamp()) - interval '1 minute';
set local role authenticated;
select is(public.consume_api_rate_limit('document_retry'), 0, 'the next window accepts requests');

select * from finish();
rollback;
