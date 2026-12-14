create function public.claim_document_job(
  lease_seconds integer default 60, target_document uuid default null
) returns table (job_id uuid, document_id uuid, attempt integer, lease_until timestamptz, object_path text)
language plpgsql security invoker set search_path = '' as $$
declare
  job public.document_jobs%rowtype;
  claimed_path text;
begin
  if lease_seconds is null or lease_seconds not between 1 and 300 then
    raise exception using errcode = '22023', message = 'Invalid lease duration';
  end if;

  -- Retire expired final attempts in bounded batches, even when nothing is claimable.
  with exhausted as (
    select j.id from public.document_jobs j
    where (target_document is null or j.document_id = target_document)
      and j.status = 'processing' and j.lease_expires_at <= clock_timestamp()
      and j.attempts = j.max_attempts
    order by j.lease_expires_at, j.id limit 20 for update skip locked
  ), failed as (
    update public.document_jobs j set status = 'failed', lease_expires_at = null,
      failure_code = 'lease_expired' from exhausted e where j.id = e.id
    returning j.document_id
  )
  update public.documents d set processing_status = 'failed', updated_at = now()
  from failed f where d.id = f.document_id;

  select j.* into job from public.document_jobs j
  join public.documents d on (d.clinic_id, d.id) = (j.clinic_id, j.document_id)
  where d.storage_state = 'ready' and (target_document is null or j.document_id = target_document)
    and j.attempts < j.max_attempts
    and ((j.status = 'pending' and j.next_attempt_at <= clock_timestamp())
      or (j.status = 'processing' and j.lease_expires_at <= clock_timestamp()))
  order by coalesce(j.lease_expires_at, j.next_attempt_at), j.id
  limit 1 for update of j skip locked;
  if not found then return; end if;

  -- Recheck after acquiring the job lock because deletion may have just committed.
  update public.documents set processing_status = 'processing', updated_at = now()
  where id = job.document_id and storage_state = 'ready' returning storage_path into claimed_path;
  if not found then return; end if;
  update public.document_jobs set status = 'processing', failure_code = null,
    attempts = attempts + 1, lease_expires_at = clock_timestamp() + make_interval(secs => lease_seconds)
  where id = job.id returning * into job;
  return query select job.id, job.document_id, job.attempts, job.lease_expires_at, claimed_path;
end;
$$;

create function public.finish_document_job(
  target_job uuid, claim_attempt integer, outcome text, base_retry_seconds integer default 15
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  job public.document_jobs%rowtype;
  retry boolean;
begin
  if outcome is null or outcome not in ('success', 'temporary', 'permanent')
    or base_retry_seconds is null or base_retry_seconds not between 1 and 300 then
    raise exception using errcode = '22023', message = 'Invalid worker result';
  end if;
  select * into job from public.document_jobs
  where id = target_job and status = 'processing' and attempts = claim_attempt
    and lease_expires_at > clock_timestamp() for update;
  if not found or job.lease_expires_at <= clock_timestamp() then return false; end if;

  retry := outcome = 'temporary' and job.attempts < job.max_attempts;
  update public.document_jobs set
    status = (case when outcome = 'success' then 'succeeded'
      when retry then 'pending' else 'failed' end)::public.document_job_status,
    lease_expires_at = null,
    next_attempt_at = case when retry then
      clock_timestamp() + make_interval(secs => least(900, base_retry_seconds * (1 << least(job.attempts - 1, 8))))
      else next_attempt_at end,
    failure_code = case when outcome <> 'success' then outcome end
  where id = job.id;
  update public.documents set
    processing_status = (case when outcome = 'success' then 'review_required'
      when retry then 'pending' else 'failed' end)::public.document_processing_status,
    updated_at = now()
  where id = job.document_id;
  return true;
end;
$$;

create function public.retry_document_job(target_clinic uuid, target_document uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare job public.document_jobs%rowtype;
begin
  if not private.has_clinic_role(target_clinic, '{staff,admin}') then
    raise exception using errcode = '42501', message = 'Access denied';
  end if;
  select j.* into job from public.document_jobs j
  join public.documents d on (d.clinic_id, d.id) = (j.clinic_id, j.document_id)
  where (j.clinic_id, j.document_id) = (target_clinic, target_document)
    and d.storage_state = 'ready'
  order by j.created_at desc limit 1 for update of j;
  if not found then raise exception using errcode = 'P0002', message = 'Job unavailable'; end if;
  if job.status <> 'failed' or job.retried_at is not null
    or job.max_attempts >= 4 or not exists (
      select 1 from public.documents where id = target_document and storage_state = 'ready'
        and processing_status = 'failed'
    ) then raise exception using errcode = '23505', message = 'Job is not eligible for retry'; end if;
  update public.document_jobs set status = 'pending', max_attempts = attempts + 1,
    next_attempt_at = now(), failure_code = null, retried_at = now() where id = job.id;
  update public.documents set processing_status = 'pending', updated_at = now() where id = target_document;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (target_clinic, auth.uid(), 'document.retry_requested', target_document);
  return job.id;
end;
$$;

create function public.get_document_job(target_clinic uuid, target_document uuid)
returns table (
  status public.document_job_status, attempts integer, failure_code text,
  next_attempt_at timestamptz, can_retry boolean, can_delete boolean
)
language sql stable security definer set search_path = '' as $$
  select j.status, j.attempts,
    case when private.has_clinic_role(target_clinic, '{staff,admin}') then j.failure_code end,
    j.next_attempt_at,
    private.has_clinic_role(target_clinic, '{staff,admin}') and j.status = 'failed'
      and j.retried_at is null and j.max_attempts < 4 and d.processing_status = 'failed',
    private.has_clinic_role(target_clinic, '{patient}') and p.user_id = auth.uid()
      and d.upload_key is not null and ((j.status = 'pending' and j.attempts = 0) or j.status = 'failed')
      and not exists (select 1 from public.ai_extractions x
        where (x.clinic_id, x.document_id) = (d.clinic_id, d.id))
  from public.document_jobs j
  join public.documents d on (d.clinic_id, d.id) = (j.clinic_id, j.document_id)
  join public.patients p on (p.clinic_id, p.id) = (d.clinic_id, d.patient_id)
  where (d.clinic_id, d.id) = (target_clinic, target_document) and d.storage_state = 'ready'
    and (private.has_clinic_role(target_clinic, '{staff,admin}')
      or (private.has_clinic_role(target_clinic, '{patient}') and p.user_id = auth.uid()))
  order by j.created_at desc limit 1;
$$;

revoke execute on function public.claim_document_job(integer, uuid),
  public.finish_document_job(uuid, integer, text, integer) from public, anon, authenticated;
grant execute on function public.claim_document_job(integer, uuid),
  public.finish_document_job(uuid, integer, text, integer) to service_role;

revoke execute on function public.retry_document_job(uuid, uuid),
  public.get_document_job(uuid, uuid) from public, anon;
grant execute on function public.retry_document_job(uuid, uuid),
  public.get_document_job(uuid, uuid) to authenticated;
