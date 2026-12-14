create table private.api_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('scheduling_write', 'document_upload', 'document_retry', 'analytics')),
  window_start timestamptz not null,
  requests integer not null check (requests > 0),
  primary key (user_id, scope)
);

alter table private.api_rate_limits enable row level security;
revoke all on private.api_rate_limits from public, anon, authenticated;

create function public.consume_api_rate_limit(request_scope text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  window_start_time timestamptz := date_trunc('minute', statement_timestamp());
  request_limit integer := case request_scope
    when 'scheduling_write' then 30
    when 'document_upload' then 30
    when 'document_retry' then 10
    when 'analytics' then 90
  end;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Sign in to continue';
  end if;
  if request_limit is null then
    raise exception using errcode = '22023', message = 'Invalid request scope';
  end if;

  insert into private.api_rate_limits as counter (user_id, scope, window_start, requests)
  values (actor, request_scope, window_start_time, 1)
  on conflict (user_id, scope) do update
  set requests = case
        when counter.window_start < excluded.window_start then 1
        else counter.requests + 1
      end,
      window_start = excluded.window_start
  where counter.window_start < excluded.window_start
    or (counter.window_start = excluded.window_start and counter.requests < request_limit);

  if found then return 0; end if;
  return greatest(1, ceil(extract(epoch from
    window_start_time + interval '1 minute' - clock_timestamp()))::integer);
end;
$$;

revoke execute on function public.consume_api_rate_limit(text) from public, anon;
grant execute on function public.consume_api_rate_limit(text) to authenticated;
