create index intake_forms_clinic_created_idx on public.intake_forms (clinic_id, created_at);
create index document_jobs_clinic_created_idx on public.document_jobs (clinic_id, created_at);
create index extraction_clinic_created_idx on public.ai_extractions (clinic_id, created_at);
create index extraction_usage_clinic_created_idx on public.extraction_usage (clinic_id, created_at);
create index assistant_usage_clinic_created_idx on public.assistant_usage (clinic_id, created_at);
create index notification_jobs_clinic_created_idx on public.notification_jobs (clinic_id, created_at);

alter table public.document_jobs
  add column first_claimed_at timestamptz,
  add column finished_at timestamptz,
  add check (finished_at is null or first_claimed_at is null or finished_at >= first_claimed_at);

create function private.record_document_job_timing()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'processing' then
    new.first_claimed_at := coalesce(old.first_claimed_at, clock_timestamp());
  elsif new.status in ('succeeded', 'failed') then
    new.finished_at := clock_timestamp();
  end if;
  return new;
end;
$$;
create trigger record_document_job_timing before update of status on public.document_jobs
for each row when (new.status is distinct from old.status)
execute function private.record_document_job_timing();
revoke all on function private.record_document_job_timing() from public, anon, authenticated;

create or replace view public.latest_intake_forms with (security_invoker = true) as
select distinct on (f.clinic_id, f.appointment_id)
  f.id, f.clinic_id, f.appointment_id, f.status, f.version, f.submitted_at, f.form_data,
  p.name as patient_name, a.starts_at, s.name as service_name, f.patient_id
from public.intake_forms f
join public.patients p on (p.clinic_id, p.id) = (f.clinic_id, f.patient_id)
join public.appointments a on (a.clinic_id, a.id) = (f.clinic_id, f.appointment_id)
left join public.services s on (s.clinic_id, s.id) = (a.clinic_id, a.service_id)
order by f.clinic_id, f.appointment_id, f.version desc;

create function private.staff_analytics_appointments(
  clinic uuid, from_time timestamptz, until_time timestamptz, zone text,
  provider_filter uuid, service_filter uuid, status_filter public.appointment_status
) returns jsonb language sql stable set search_path = '' as $$
  with selected as materialized (
    select a.* from public.appointments a
    where a.clinic_id = clinic and a.starts_at >= from_time and a.starts_at < until_time
      and (provider_filter is null or a.provider_id = provider_filter)
      and (service_filter is null or a.service_id = service_filter)
      and (status_filter is null or a.status = status_filter)
  ), totals as (
    select count(*) as total, count(*) filter (where status = 'cancelled') as cancelled,
      count(*) filter (where status = 'completed' and ends_at <= statement_timestamp()) as completed,
      count(*) filter (where status = 'no_show' and ends_at <= statement_timestamp()) as no_show,
      count(*) filter (where status in ('completed', 'no_show', 'cancelled')
        and ends_at <= statement_timestamp()) as closed,
      count(*) filter (where status = 'cancelled' and ends_at <= statement_timestamp()) as closed_cancelled
    from selected
  ), working as (
    select provider_id, range_agg(tstzrange(
      greatest(starts_at, from_time), least(ends_at, until_time), '[)'
    )) as windows
    from public.availability where clinic_id = clinic and ends_at > from_time and starts_at < until_time
      and (provider_filter is null or provider_id = provider_filter)
    group by provider_id
  ), booked as (
    select provider_id, range_agg(tstzrange(
      greatest(starts_at, from_time), least(ends_at, until_time), '[)'
    )) as windows
    from public.appointments where clinic_id = clinic and ends_at > from_time and starts_at < until_time
      and status in ('scheduled', 'confirmed', 'checked_in', 'completed')
      and (provider_filter is null or provider_id = provider_filter)
      and (service_filter is null or service_id = service_filter)
      and (status_filter is null or status = status_filter)
    group by provider_id
  ), utilization as (
    select w.provider_id,
      (select sum(extract(epoch from upper(r) - lower(r))) / 60 from unnest(w.windows) r) as available,
      coalesce((select sum(extract(epoch from upper(r) - lower(r))) / 60
        from unnest(w.windows * b.windows) r), 0) as occupied
    from working w left join booked b using (provider_id)
  )
  select jsonb_build_object(
    'metrics', jsonb_build_object(
      'Appointments', total, 'Completed (elapsed)', completed,
      'Cancelled', cancelled, 'No-show (elapsed)', no_show,
      'Cancellation rate (%)', round(100.0 * closed_cancelled / nullif(closed, 0), 2),
      'Completion rate (%)', round(100.0 * completed / nullif(closed, 0), 2),
      'No-show rate (%)', round(100.0 * no_show / nullif(completed + no_show, 0), 2),
      'Closed elapsed appointments', closed,
      'Available minutes', (select sum(available) from utilization),
      'Booked minutes within availability', (select sum(occupied) from utilization),
      'Provider utilization (%)', (select round(100.0 * sum(occupied) / nullif(sum(available), 0), 2)
        from utilization)
    ),
    'series', jsonb_build_object(
      'Appointments by clinic day', coalesce((
        select jsonb_object_agg(day::date, coalesce(d.total, 0) order by day)
        from generate_series((from_time at time zone zone)::date::timestamp,
          (until_time at time zone zone)::date::timestamp - interval '1 day', interval '1 day') day
        left join (
          select (starts_at at time zone zone)::date as local_day, count(*) total
          from selected group by 1
        ) d on d.local_day = day::date
      ), '{}'::jsonb),
      'Appointments by status', coalesce((select jsonb_object_agg(status, n) from (
        select status, count(*) n from selected group by status
      ) s), '{}'::jsonb),
      'Appointments by provider', coalesce((select jsonb_object_agg(name, n) from (
        select p.name || ' (' || a.provider_id::text || ')' as name, count(*) n from selected a
        join public.providers v on v.clinic_id = clinic and v.id = a.provider_id
        join public.profiles p on p.id = v.user_id group by 1 order by n desc, 1 limit 25
      ) s), '{}'::jsonb),
      'Appointments by service', coalesce((select jsonb_object_agg(name, n) from (
        select s.name, count(*) n from selected a join public.services s
          on s.clinic_id = clinic and s.id = a.service_id group by 1 order by n desc, 1 limit 25
      ) s), '{}'::jsonb)
    )
  ) from totals;
$$;

create function private.staff_analytics_automation(clinic uuid, from_time timestamptz, until_time timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  with documents as (
    select d.processing_status, count(*) n from public.documents d where d.clinic_id = clinic
      and d.storage_state = 'ready' and d.created_at >= from_time and d.created_at < until_time group by 1
  ), jobs as (
    select count(*) total, count(*) filter (where status = 'succeeded') succeeded,
      count(*) filter (where status = 'failed') failed, count(*) filter (where attempts > 1) retried,
      round(avg(extract(epoch from finished_at - first_claimed_at)), 2) average_seconds,
      percentile_cont(0.5) within group (order by extract(epoch from finished_at - first_claimed_at)) median_seconds
    from public.document_jobs where clinic_id = clinic and created_at >= from_time and created_at < until_time
  ), extraction as (
    select count(*) total, count(*) filter (where review_status in ('review_required', 'changes_requested')) pending,
      count(*) filter (where review_status = 'approved') approved,
      count(*) filter (where review_status = 'rejected') rejected,
      count(*) filter (where review_status = 'approved' and verified_correction is distinct from original_result) corrected,
      count(*) filter (where provider = 'mock') mock_count,
      round(avg(processing_ms), 2) average_ms,
      percentile_cont(0.5) within group (order by processing_ms) median_ms,
      round(avg(extract(epoch from reviewed_at - created_at))
        filter (where reviewed_at >= created_at and review_status in ('approved', 'rejected')), 2) review_seconds
    from public.ai_extractions where clinic_id = clinic and created_at >= from_time and created_at < until_time
  ), usage as (
    select provider, count(*) calls, count(*) filter (where used_fallback) fallbacks,
      sum(input_tokens) input_tokens, sum(output_tokens) output_tokens, sum(estimated_cost_micro_usd) cost
    from public.extraction_usage where clinic_id = clinic and created_at >= from_time and created_at < until_time
    group by provider
  ), assistant as (
    select metrics from public.assistant_usage where clinic_id = clinic and operation = 'chat'
      and created_at >= from_time and created_at < until_time
  ), assistant_attempts as (
    select attempt from assistant
    cross join lateral jsonb_array_elements(coalesce(metrics->'attempts', '[]'::jsonb)) attempt
    where metrics->>'mode' = 'live'
  )
  select jsonb_build_object('metrics', jsonb_build_object(
    'Unique ready uploads', (select coalesce(sum(n), 0) from documents),
    'Document jobs', jobs.total, 'Successful document jobs', jobs.succeeded,
    'Failed document jobs', jobs.failed, 'Document jobs with retries', jobs.retried,
    'Document job success rate (%)', round(100.0 * jobs.succeeded / nullif(jobs.succeeded + jobs.failed, 0), 2),
    'Mean document job duration (s)', jobs.average_seconds, 'Median document job duration (s)', jobs.median_seconds,
    'Extractions', extraction.total, 'Extractions awaiting review', extraction.pending,
    'Approved extractions', extraction.approved, 'Rejected extractions', extraction.rejected,
    'Approved with changes', extraction.corrected,
    'Mock extraction results', extraction.mock_count,
    'Extraction approval rate (%)', round(100.0 * extraction.approved /
      nullif(extraction.approved + extraction.rejected, 0), 2),
    'Mean AI processing time (ms)', extraction.average_ms, 'Median AI processing time (ms)', extraction.median_ms,
    'Mean closed extraction review time (s)', extraction.review_seconds,
    'Live extraction input tokens', (select sum(input_tokens) from usage where provider <> 'mock'),
    'Live extraction output tokens', (select sum(output_tokens) from usage where provider <> 'mock'),
    'Live estimated extraction cost (micro USD)', (select sum(cost) from usage where provider <> 'mock'),
    'Live extraction fallback calls', (select coalesce(sum(fallbacks), 0) from usage where provider <> 'mock'),
    'Live extraction fallback call rate (%)', (select round(100.0 * sum(fallbacks) / nullif(sum(calls), 0), 2)
      from usage),
    'Assistant requests', (select count(*) from assistant),
    'Mock assistant requests', (select count(*) from assistant where metrics->>'mode' = 'mock'),
    'Live assistant requests', (select count(*) from assistant where metrics->>'mode' = 'live'),
    'Mean assistant request time (ms)', (select round(avg((metrics->>'durationMs')::numeric), 2) from assistant),
    'Mean vector retrieval time (ms)', (select round(avg((metrics->>'vectorMs')::numeric), 2) from assistant),
    'Mean keyword retrieval time (ms)', (select round(avg((metrics->>'keywordMs')::numeric), 2) from assistant),
    'Responses with citations', (select count(*) from assistant where (metrics->>'citations')::integer > 0),
    'Live assistant fallback calls', (select count(*) from assistant_attempts where attempt->>'fallback' = 'true'),
    'Live assistant fallback call rate (%)', (select round(100.0 *
      count(*) filter (where attempt->>'fallback' = 'true') / nullif(count(*), 0), 2) from assistant_attempts),
    'Live mean assistant generation attempt (ms)', (select round(avg((attempt->>'durationMs')::numeric), 2)
      from assistant_attempts),
    'Live assistant input tokens', (select sum((attempt->>'inputTokens')::bigint) from assistant_attempts),
    'Live assistant output tokens', (select sum((attempt->>'outputTokens')::bigint) from assistant_attempts),
    'Live estimated assistant generation cost (micro USD)',
      (select sum((attempt->>'estimatedCostMicroUsd')::bigint) from assistant_attempts),
    'Live estimated assistant embedding cost (micro USD)',
      (select sum((metrics->>'embeddingCostMicroUsd')::bigint) from assistant where metrics->>'mode' = 'live'),
    'Published knowledge documents', (select count(*) from public.knowledge_documents
      where clinic_id = clinic and published),
    'Published knowledge chunks', (select count(*) from public.knowledge_chunks k
      join public.knowledge_documents d on (d.clinic_id, d.id) = (k.clinic_id, k.document_id)
      where d.clinic_id = clinic and d.published)
  ), 'series', jsonb_build_object(
    'Unique uploads by current status', coalesce((select jsonb_object_agg(processing_status, n) from documents), '{}'),
    'Extraction calls by provider', coalesce((select jsonb_object_agg(provider, calls) from usage), '{}'),
    'Assistant requests by outcome', coalesce((select jsonb_object_agg(outcome, n) from (
      select coalesce(metrics->>'outcome', 'unavailable') outcome, count(*) n from assistant group by 1
    ) a), '{}')
  )) from jobs cross join extraction;
$$;

-- The other clinic datasets include worker-only tables. Check the verified staff role at entry,
-- scope every read explicitly and return fixed aggregate fields without raw worker metadata.
create function public.get_staff_analytics(
  target_clinic uuid, section text, start_day date default null, end_day date default null,
  target_provider uuid default null, target_service uuid default null,
  visit_status public.appointment_status default null, date_preset text default 'today'
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  local_today date;
  from_time timestamptz;
  until_time timestamptz;
  result jsonb;
begin
  perform private.scheduling_staff(target_clinic);
  select timezone into strict zone from public.clinics where id = target_clinic;
  local_today := (statement_timestamp() at time zone zone)::date;
  if start_day is null and end_day is null then
    start_day := case date_preset
      when 'today' then local_today
      when 'week' then local_today - 6
      when 'month' then local_today - 29
      when 'current-month' then date_trunc('month', local_today)::date
    end;
    end_day := local_today;
  end if;
  if start_day is null or end_day is null or not isfinite(start_day) or not isfinite(end_day)
    or start_day < date '2000-01-01' or end_day > date '2100-12-31'
    or end_day - start_day not between 0 and 92
    then raise exception using errcode = '22023', message = 'Select a date range of up to 93 days'; end if;
  from_time := start_day::timestamp at time zone zone;
  until_time := (end_day + 1)::timestamp at time zone zone;

  case section
    when 'appointments' then
      if (target_provider is not null and not exists (select 1 from public.providers where clinic_id = target_clinic and id = target_provider))
        or (target_service is not null and not exists (select 1 from public.services where clinic_id = target_clinic and id = target_service))
        then raise exception using errcode = '22023', message = 'Invalid appointment filter'; end if;
      result := private.staff_analytics_appointments(target_clinic, from_time, until_time, zone,
        target_provider, target_service, visit_status);
    when 'overview' then
      with visits as (
        select status, starts_at from public.appointments where clinic_id = target_clinic
          and starts_at >= local_today::timestamp at time zone zone
          and starts_at < (local_today + 1)::timestamp at time zone zone
      ), queue as (
        select category, due_at from public.tasks where clinic_id = target_clinic
          and status in ('open', 'in_progress')
      )
      select jsonb_build_object('metrics', jsonb_build_object(
        'Appointments today', (select count(*) from visits),
        'Checked in today', (select count(*) from visits where status = 'checked_in'),
        'Completed today', (select count(*) from visits where status = 'completed'),
        'Cancelled today', (select count(*) from visits where status = 'cancelled'),
        'No-show today', (select count(*) from visits where status = 'no_show'),
        'Upcoming today', (select count(*) from visits where status in ('scheduled', 'confirmed')
          and starts_at >= statement_timestamp()),
        'Intake awaiting review', (select count(*) from public.intake_forms where clinic_id = target_clinic
          and status in ('submitted', 'under_review')),
        'Intake corrections', (select count(*) from queue where category = 'intake_correction'),
        'Documents awaiting processing', (select count(*) from public.documents where clinic_id = target_clinic
          and storage_state = 'ready' and processing_status in ('pending', 'processing')),
        'Document processing follow-ups', (select count(*) from queue where category = 'extraction_failure'),
        'Extractions awaiting review', (select count(*) from public.ai_extractions where clinic_id = target_clinic
          and review_status in ('review_required', 'changes_requested')),
        'Open tasks', (select count(*) from queue),
        'Overdue tasks', (select count(*) from queue where due_at < statement_timestamp()),
        'Notification follow-ups', (select count(*) from queue where category = 'notification_failure')
      ), 'series', '{}'::jsonb) into result;
      start_day := local_today;
      end_day := local_today;
    when 'intake' then
      with first_versions as (
        select appointment_id from public.intake_forms where clinic_id = target_clinic and version = 1
          and created_at >= from_time and created_at < until_time
      ), latest as (
        select f.* from first_versions v cross join lateral (
          select f.* from public.intake_forms f where f.clinic_id = target_clinic
            and f.appointment_id = v.appointment_id order by version desc limit 1
        ) f
      ), totals as (
        select count(*) total, count(*) filter (where status = 'approved') approved,
          count(*) filter (where submitted_at is not null) submitted,
          count(*) filter (where status in ('submitted', 'under_review')) pending,
          count(*) filter (where status = 'changes_requested') changes,
          round(avg(extract(epoch from reviewed_at - submitted_at))
            filter (where reviewed_at >= submitted_at), 2) review_seconds
        from latest
      )
      select jsonb_build_object('metrics', jsonb_build_object(
        'Unique forms', total, 'Submitted latest forms', submitted, 'Awaiting review', pending,
        'Corrections requested', changes, 'Approved', approved, 'Drafts', total - submitted,
        'Submission rate (%)', round(100.0 * submitted / nullif(total, 0), 2),
        'Mean intake review time (s)', review_seconds
      ), 'series', jsonb_build_object('Current intake status', coalesce((
        select jsonb_object_agg(status, n) from (select status, count(*) n from latest group by status) s
      ), '{}'))) into result from totals;
    when 'automation' then
      result := private.staff_analytics_automation(target_clinic, from_time, until_time);
    when 'notifications' then
      with cohort as (
        select * from public.notification_jobs where clinic_id = target_clinic
          and created_at >= from_time and created_at < until_time
      ), totals as (
        select count(*) total, count(*) filter (where status = 'pending') pending,
          count(*) filter (where status = 'pending' and greatest(scheduled_at, next_attempt_at) > statement_timestamp()) scheduled,
          count(*) filter (where status = 'pending' and last_error is not null) retry_pending,
          count(*) filter (where status = 'failed') failed,
          count(*) filter (where status = 'uncertain') uncertain,
          count(*) filter (where status = 'cancelled') cancelled,
          count(*) filter (where attempts > 1) retried,
          count(*) filter (where accepted_at is not null and provider_message_id like 'mock-%') mock_accepted,
          count(*) filter (where accepted_at is not null and provider_message_id not like 'mock-%') ses_accepted,
          count(*) filter (where accepted_at is not null) accepted,
          count(*) filter (where delivered_at is not null) delivered,
          round(avg(extract(epoch from processed_at - greatest(created_at, scheduled_at)))
            filter (where processed_at >= greatest(created_at, scheduled_at) and status <> 'cancelled'), 2) elapsed
        from cohort
      )
      select jsonb_build_object('metrics', jsonb_build_object(
        'Notification jobs', total, 'Pending jobs', pending, 'Future or deferred pending jobs', scheduled,
        'Pending retries after errors', retry_pending, 'Failed jobs', failed, 'Uncertain sends', uncertain,
        'Cancelled jobs', cancelled, 'Jobs with retries', retried, 'Mock acceptances', mock_accepted,
        'SES acceptances', ses_accepted, 'Confirmed delivery events', delivered,
        'Acceptance rate, all modes (%)', round(100.0 * accepted / nullif(accepted + failed + uncertain, 0), 2),
        'Mean elapsed to terminal outcome (s)', elapsed
      ), 'series', jsonb_build_object('Notification outcomes', coalesce((
        select jsonb_object_agg(status, n) from (select status, count(*) n from cohort group by status) s
      ), '{}'))) into result from totals;
    when 'tasks' then
      with cohort as (
        select * from public.tasks where clinic_id = target_clinic
          and created_at >= from_time and created_at < until_time
      )
      select jsonb_build_object('metrics', jsonb_build_object(
        'Active tasks', count(*) filter (where status in ('open', 'in_progress')),
        'Unassigned active tasks', count(*) filter (where status in ('open', 'in_progress') and assigned_to is null),
        'In progress', count(*) filter (where status = 'in_progress'),
        'Overdue active tasks', count(*) filter (where status in ('open', 'in_progress') and due_at < statement_timestamp()),
        'Completed tasks', count(*) filter (where status = 'completed'),
        'Cancelled tasks', count(*) filter (where status = 'cancelled'),
        'Mean completion time (s)', round(avg(extract(epoch from completed_at - created_at))
          filter (where completed_at >= created_at), 2),
        'Median completion time (s)', percentile_cont(0.5) within group
          (order by extract(epoch from completed_at - created_at)) filter (where completed_at >= created_at)
      ), 'series', jsonb_build_object(
        'Active tasks by priority', coalesce((select jsonb_object_agg(priority, n) from (
          select priority, count(*) n from cohort where status in ('open', 'in_progress') group by priority
        ) s), '{}'),
        'Active tasks by category', coalesce((select jsonb_object_agg(category, n) from (
          select category, count(*) n from cohort where status in ('open', 'in_progress') group by category
        ) s), '{}'),
        'Active tasks by assignee', coalesce((select jsonb_object_agg(assignee, n) from (
          select coalesce(p.name || ' (' || c.assigned_to::text || ')', 'Unassigned') assignee, count(*) n
          from cohort c left join public.profiles p on p.id = c.assigned_to
          where c.status in ('open', 'in_progress') group by 1 order by n desc, 1 limit 25
        ) s), '{}')
      )) into result from cohort;
    else raise exception using errcode = '22023', message = 'Invalid analytics section';
  end case;
  return result || jsonb_build_object('timezone', zone, 'startDay', start_day, 'endDay', end_day);
end;
$$;

revoke all on function private.staff_analytics_appointments(
  uuid, timestamptz, timestamptz, text, uuid, uuid, public.appointment_status
), private.staff_analytics_automation(uuid, timestamptz, timestamptz)
from public, anon, authenticated;
revoke all on function public.get_staff_analytics(
  uuid, text, date, date, uuid, uuid, public.appointment_status, text
) from public, anon, authenticated;
grant execute on function public.get_staff_analytics(
  uuid, text, date, date, uuid, uuid, public.appointment_status, text
) to authenticated;

create function public.list_staff_notification_failures(
  target_clinic uuid, page_number integer default 1, target_job uuid default null
) returns table (id uuid, appointment_id uuid, event_type public.notification_event_type,
  status public.notification_job_status, attempts integer, scheduled_at timestamptz, processed_at timestamptz,
  last_error text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.scheduling_staff(target_clinic);
  if page_number is null or page_number not between 1 and 1000 then
    raise exception using errcode = '22023', message = 'Invalid page';
  end if;
  return query select j.id, j.appointment_id, j.event_type, j.status, j.attempts,
    j.scheduled_at, j.processed_at, j.last_error
  from public.notification_jobs j where j.clinic_id = target_clinic
    and j.status in ('failed', 'uncertain') and (target_job is null or j.id = target_job)
  order by j.created_at desc, j.id offset (page_number - 1) * 20 limit 21;
end;
$$;
revoke all on function public.list_staff_notification_failures(uuid, integer, uuid)
from public, anon, authenticated;
grant execute on function public.list_staff_notification_failures(uuid, integer, uuid) to authenticated;

create function private.can_receive_staff_operations(requested_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clinic_memberships m
    join auth.users u on u.id = m.user_id and u.email_confirmed_at is not null
    where m.user_id = (select auth.uid()) and m.role in ('staff', 'admin')
      and requested_topic = 'operations:staff:' || m.clinic_id
  );
$$;
revoke all on function private.can_receive_staff_operations(text) from public, anon, authenticated;
grant execute on function private.can_receive_staff_operations(text) to authenticated;
create policy staff_operations_broadcast_receive on realtime.messages for select to authenticated
using (extension = 'broadcast' and topic = (select realtime.topic())
  and private.can_receive_staff_operations((select realtime.topic())));

create function private.broadcast_staff_operations_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'operations:staff:' || coalesce(new.clinic_id, old.clinic_id), true);
  return null;
end;
$$;
revoke all on function private.broadcast_staff_operations_change() from public, anon, authenticated;

create trigger broadcast_staff_appointments after insert or update or delete on public.appointments
for each row execute function private.broadcast_staff_operations_change();
create trigger broadcast_staff_intake after insert or update of status or delete on public.intake_forms
for each row execute function private.broadcast_staff_operations_change();
create trigger broadcast_staff_documents after insert or update of processing_status, storage_state or delete on public.documents
for each row execute function private.broadcast_staff_operations_change();
create trigger broadcast_staff_extractions after insert or update of review_status or delete on public.ai_extractions
for each row execute function private.broadcast_staff_operations_change();
create trigger broadcast_staff_tasks after insert or update or delete on public.tasks
for each row execute function private.broadcast_staff_operations_change();
create trigger broadcast_staff_notifications after insert or update of status or delete on public.notification_jobs
for each row execute function private.broadcast_staff_operations_change();
