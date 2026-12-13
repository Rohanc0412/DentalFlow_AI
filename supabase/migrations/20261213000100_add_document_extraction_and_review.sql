alter type public.extraction_review_status add value 'rejected';

alter table public.document_jobs add unique (clinic_id, document_id, id);
alter table public.document_jobs drop constraint document_jobs_failure_code_check;
alter table public.document_jobs add constraint document_jobs_failure_code_check check (
  failure_code in ('temporary', 'permanent', 'lease_expired', 'unsupported_document',
    'document_limit', 'unreadable_document', 'storage_unavailable', 'configuration', 'timeout',
    'transient', 'provider', 'invalid_output', 'budget_limit')
);
alter table public.ai_extractions
  add unique (clinic_id, id),
  add column document_job_id uuid,
  add foreign key (clinic_id, document_id, document_job_id)
    references public.document_jobs (clinic_id, document_id, id),
  add column provider text check (provider in ('openai', 'claude', 'mock')),
  add column schema_version text,
  add column processing_ms integer check (processing_ms >= 0),
  add column input_tokens integer check (input_tokens >= 0),
  add column output_tokens integer check (output_tokens >= 0),
  add column estimated_cost_micro_usd integer check (estimated_cost_micro_usd >= 0),
  add column used_fallback boolean not null default false,
  add column validation_flags jsonb not null default '{}'
    check (jsonb_typeof(validation_flags) = 'object'),
  add column revision integer not null default 0 check (revision between 0 and 20),
  add column reviewed_by uuid,
  add column reviewed_at timestamptz,
  add foreign key (clinic_id, reviewed_by) references public.clinic_memberships (clinic_id, user_id);

alter table public.tasks
  add column extraction_id uuid,
  add unique (extraction_id),
  add foreign key (clinic_id, extraction_id) references public.ai_extractions (clinic_id, id);

create table public.extraction_reviews (
  clinic_id uuid not null,
  extraction_id uuid not null,
  revision integer not null check (revision between 1 and 20),
  reviewer_id uuid not null,
  decision text not null check (decision in ('save', 'approve', 'reject', 'request_changes')),
  notes text not null check (length(notes) <= 1000),
  created_at timestamptz not null default now(),
  primary key (extraction_id, revision),
  foreign key (clinic_id, extraction_id) references public.ai_extractions (clinic_id, id),
  foreign key (clinic_id, reviewer_id) references public.clinic_memberships (clinic_id, user_id)
);
alter table public.extraction_reviews enable row level security;
revoke all on public.extraction_reviews from public, anon, authenticated;
grant select on public.extraction_reviews to authenticated;
grant all on public.extraction_reviews to service_role;
create policy extraction_reviews_read on public.extraction_reviews for select to authenticated
using (private.has_clinic_role(clinic_id, '{staff,admin}'));

-- Retain spend reservations after deletion of a failed document. No source content is stored here.
create table public.extraction_usage (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  job_id uuid not null,
  claim_attempt integer not null check (claim_attempt between 1 and 4),
  provider text not null check (provider in ('openai', 'claude')),
  model text not null,
  used_fallback boolean not null,
  reserved_micro_usd integer not null check (reserved_micro_usd > 0),
  estimated_cost_micro_usd integer check (estimated_cost_micro_usd >= 0),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  duration_ms integer check (duration_ms >= 0),
  outcome text not null default 'reserved' check (outcome in (
    'reserved', 'success', 'configuration', 'timeout', 'transient', 'provider', 'invalid_output', 'input_limit'
  )),
  created_at timestamptz not null default now()
);
create index extraction_usage_created_idx on public.extraction_usage (created_at);
create index extraction_usage_job_idx on public.extraction_usage (job_id);
alter table public.extraction_usage enable row level security;
revoke all on public.extraction_usage from public, anon, authenticated;
grant all on public.extraction_usage to service_role;

-- Serialize reservation against the application budget across workers and leases.
create function public.reserve_extraction_usage(
  target_job uuid, claim_attempt integer, provider_name text, model_name text, fallback boolean,
  reservation integer, job_budget integer, daily_budget integer, job_calls integer, clinic_calls integer
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  job public.document_jobs%rowtype;
  usage_id uuid;
  day_start timestamptz := date_trunc('day', now(), 'UTC');
begin
  perform pg_advisory_xact_lock(70410);
  select * into job from public.document_jobs
  where id = target_job and status = 'processing'
    and attempts = claim_attempt and lease_expires_at > clock_timestamp() for update;
  if not found or job.lease_expires_at <= clock_timestamp() then return null; end if;
  if (select count(*) from public.extraction_usage where job_id = target_job) >= job_calls
    or (select count(*) from public.extraction_usage
      where clinic_id = job.clinic_id and created_at >= day_start) >= clinic_calls
    or (select coalesce(sum(coalesce(estimated_cost_micro_usd, reserved_micro_usd)), 0)
      from public.extraction_usage where job_id = target_job) + reservation > job_budget
    or (select coalesce(sum(coalesce(estimated_cost_micro_usd, reserved_micro_usd)), 0)
      from public.extraction_usage where created_at >= day_start) + reservation > daily_budget
  then return null; end if;

  insert into public.extraction_usage (
    clinic_id, job_id, claim_attempt, provider, model, used_fallback, reserved_micro_usd
  ) values (
    job.clinic_id, job.id, claim_attempt, provider_name, model_name, fallback, reservation
  ) returning id into usage_id;
  return usage_id;
end;
$$;

create function public.settle_document_extraction(
  target_job uuid, claim_attempt integer, outcome text, failure text default null,
  extraction jsonb default null
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  job public.document_jobs%rowtype;
  extraction_id uuid;
begin
  if (outcome = 'success') is distinct from (extraction is not null)
    or (outcome <> 'success' and (failure is null or failure not in (
      'unsupported_document', 'document_limit', 'unreadable_document', 'storage_unavailable',
      'configuration', 'timeout', 'transient', 'provider', 'invalid_output', 'budget_limit'
    )))
  then raise exception using errcode = '22023', message = 'Invalid extraction result'; end if;

  if not public.finish_document_job(target_job, claim_attempt, outcome) then return false; end if;
  select * into strict job from public.document_jobs where id = target_job;
  if outcome = 'success' then
    insert into public.ai_extractions (
      clinic_id, document_id, document_job_id, original_result, provider, model,
      prompt_version, schema_version, processing_ms, input_tokens, output_tokens,
      estimated_cost_micro_usd, used_fallback, validation_flags
    ) values (
      job.clinic_id, job.document_id, job.id, extraction -> 'original', extraction ->> 'provider',
      extraction ->> 'model', extraction ->> 'promptVersion', extraction ->> 'schemaVersion',
      (extraction ->> 'processingMs')::integer, (extraction ->> 'inputTokens')::integer,
      (extraction ->> 'outputTokens')::integer, (extraction ->> 'cost')::integer,
      (extraction ->> 'fallback')::boolean, extraction -> 'flags'
    ) returning id into extraction_id;
    insert into public.tasks (clinic_id, extraction_id, title)
    values (job.clinic_id, extraction_id, 'Review document extraction');
  else
    update public.document_jobs set failure_code = failure where id = job.id;
  end if;
  insert into public.audit_logs (clinic_id, action, entity_id)
  values (job.clinic_id, 'document.extraction_' || job.status, job.document_id);
  return true;
end;
$$;

-- Nitro validates the complete correction schema and supplies the verified session identity.
-- Only its trusted server client can execute this mutation. Recheck role and tenant on every write.
create function public.review_document_extraction(
  target_clinic uuid, target_document uuid, reviewer uuid, expected_revision integer,
  action text, correction jsonb, review_notes text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  result public.ai_extractions%rowtype;
  next_status public.extraction_review_status;
begin
  perform 1 from public.clinic_memberships
  where (clinic_id, user_id) = (target_clinic, reviewer) and role in ('staff', 'admin') for share;
  if not found then raise exception using errcode = '42501', message = 'Access denied'; end if;

  select * into result from public.ai_extractions
  where (clinic_id, document_id) = (target_clinic, target_document) for update;
  if not found then raise exception using errcode = 'P0002', message = 'Extraction unavailable'; end if;
  if expected_revision is distinct from result.revision or result.revision >= 20
    or (result.revision >= 19 and action in ('save', 'request_changes'))
    or result.review_status in ('approved', 'rejected')
  then raise exception using errcode = '23505', message = 'Extraction review changed'; end if;
  if action is null or action not in ('save', 'approve', 'request_changes', 'reject')
    or jsonb_typeof(correction) is distinct from 'object'
    or review_notes is null or length(review_notes) > 1000
    or (action in ('request_changes', 'reject') and btrim(review_notes) = '')
    or (action = 'approve' and (
      coalesce(btrim(correction ->> 'patientName'), '') = ''
      or coalesce(btrim(correction ->> 'reasonForVisit'), '') = ''
    ))
  then raise exception using errcode = '22023', message = 'Invalid review'; end if;

  next_status := case action
    when 'approve' then 'approved'
    when 'reject' then 'rejected'
    when 'request_changes' then 'changes_requested'
    else result.review_status end;
  update public.ai_extractions set review_status = next_status, verified_correction = correction,
    reviewed_by = reviewer, reviewed_at = clock_timestamp(), revision = revision + 1
  where id = result.id;
  if action in ('approve', 'reject') then
    update public.documents set processing_status = case when action = 'approve'
      then 'approved'::public.document_processing_status else 'failed'::public.document_processing_status end,
      updated_at = now()
    where (clinic_id, id) = (target_clinic, target_document);
    update public.tasks set status = case when action = 'approve'
      then 'completed'::public.task_status else 'cancelled'::public.task_status end
    where extraction_id = result.id;
  end if;
  insert into public.extraction_reviews (clinic_id, extraction_id, revision, reviewer_id, decision, notes)
  values (target_clinic, result.id, result.revision + 1, reviewer, action, review_notes);
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (target_clinic, reviewer, 'document.review_' || action, result.id);
  return result.id;
end;
$$;

revoke execute on function public.reserve_extraction_usage(uuid, integer, text, text, boolean,
  integer, integer, integer, integer, integer),
  public.settle_document_extraction(uuid, integer, text, text, jsonb),
  public.review_document_extraction(uuid, uuid, uuid, integer, text, jsonb, text)
from public, anon, authenticated;
grant execute on function public.reserve_extraction_usage(uuid, integer, text, text, boolean,
  integer, integer, integer, integer, integer),
  public.settle_document_extraction(uuid, integer, text, text, jsonb),
  public.review_document_extraction(uuid, uuid, uuid, integer, text, jsonb, text)
to service_role;

-- Convert legacy mock successes without an extraction into claimable jobs exactly once.
with legacy as (
  update public.document_jobs j set status = 'pending', attempts = 0, next_attempt_at = now(),
    retried_at = null, failure_code = null
  from public.documents d
  where (d.clinic_id, d.id) = (j.clinic_id, j.document_id) and j.status = 'succeeded'
    and d.storage_state = 'ready' and d.processing_status = 'review_required'
    and not exists (select 1 from public.ai_extractions x
      where (x.clinic_id, x.document_id) = (j.clinic_id, j.document_id))
  returning j.document_id
)
update public.documents d set processing_status = 'pending', updated_at = now()
from legacy where d.id = legacy.document_id;
