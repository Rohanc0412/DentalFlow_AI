alter table public.appointments
  add column notification_revision integer not null default 1 check (notification_revision > 0);

create function private.revise_appointment_notifications()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.notification_revision := old.notification_revision + 1;
  return new;
end;
$$;
revoke all on function private.revise_appointment_notifications()
from public, anon, authenticated, service_role;

create trigger appointments_notification_revision
before update of starts_at, status on public.appointments for each row
when (new.starts_at is distinct from old.starts_at or (new.status = 'cancelled' and old.status <> 'cancelled'))
execute function private.revise_appointment_notifications();

alter table public.notification_jobs
  add column appointment_revision integer not null default 1 check (appointment_revision > 0),
  add column appointment_starts_at timestamptz,
  add column max_attempts integer not null default 3 check (max_attempts between 1 and 6),
  add column next_attempt_at timestamptz,
  add column lease_id uuid,
  add column lease_expires_at timestamptz,
  add column send_started_at timestamptz,
  add column processed_at timestamptz,
  add column accepted_at timestamptz,
  add column delivered_at timestamptz,
  add column last_error text check (last_error in (
    'expired_claim', 'missing_recipient', 'invalid_payload', 'recipient_not_allowed',
    'provider_rejected', 'provider_throttled', 'invoke_unavailable', 'uncertain_send'
  ));

-- Preserve history. A legacy processing row has no evidence that sending did not start.
update public.notification_jobs j set
  appointment_starts_at = case when j.event_type = 'appointment_reminder'
    then j.scheduled_at + interval '24 hours' else a.starts_at end,
  max_attempts = greatest(3, least(j.attempts, 6)),
  attempts = least(j.attempts, 6),
  status = case when j.status = 'processing' then 'uncertain'::public.notification_job_status
    when j.status = 'pending' and j.attempts >= 3 then 'failed'::public.notification_job_status
    else j.status end,
  processed_at = case when j.status = 'processing' or (j.status = 'pending' and j.attempts >= 3)
    then statement_timestamp() end,
  last_error = case when j.status = 'processing' then 'uncertain_send' end
from public.appointments a where (a.clinic_id, a.id) = (j.clinic_id, j.appointment_id);

-- Older appointment events did not preserve a timestamp snapshot. Keep the latest event
-- eligible and preserve older events as history without sending details from a newer revision.
update public.notification_jobs j set status = 'cancelled', processed_at = statement_timestamp()
where j.status = 'pending' and j.event_type in ('booking_confirmation', 'appointment_rescheduled')
  and exists (
    select 1 from public.notification_jobs newer
    where (newer.clinic_id, newer.appointment_id) = (j.clinic_id, j.appointment_id)
      and newer.event_type in ('appointment_rescheduled', 'appointment_cancelled')
      and newer.scheduled_at > j.scheduled_at
  );

alter table public.notification_jobs
  add check (attempts <= max_attempts),
  add check ((status = 'processing') = (lease_id is not null and lease_expires_at is not null)),
  add check ((lease_id is null) = (lease_expires_at is null)),
  add check (send_started_at is null or status = 'processing'),
  add check (delivered_at is null or (accepted_at is not null and status = 'delivered'));

drop index public.notification_jobs_due_idx;
create index notification_jobs_due_idx on public.notification_jobs
  ((greatest(scheduled_at, next_attempt_at)), id) where status = 'pending';
create index notification_jobs_expired_lease_idx on public.notification_jobs
  (lease_expires_at, id) where status = 'processing';

alter table public.notifications
  add column appointment_id uuid,
  add column event_type public.notification_event_type,
  add column idempotency_key text unique,
  add foreign key (clinic_id, appointment_id)
    references public.appointments (clinic_id, id) on delete cascade;

drop policy notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated
using (user_id = (select auth.uid()) and private.has_clinic_role(clinic_id, '{patient}'));
create index notifications_unread_idx on public.notifications (clinic_id, user_id)
  where read_at is null;

create function private.record_patient_notification(job public.notification_jobs)
returns void language sql set search_path = '' as $$
  insert into public.notifications (clinic_id, user_id, appointment_id, event_type, message, idempotency_key)
  select job.clinic_id, p.user_id, job.appointment_id, job.event_type,
    case job.event_type
      when 'booking_confirmation' then 'Your appointment was booked.'
      when 'appointment_rescheduled' then 'Your appointment was rescheduled.'
      when 'appointment_cancelled' then 'Your appointment was cancelled.'
      when 'appointment_reminder' then 'Your appointment is coming up.'
      when 'intake_reminder' then 'Complete your intake before your appointment.'
    end,
    job.idempotency_key
  from public.appointments a
  join public.patients p on (p.clinic_id, p.id) = (a.clinic_id, a.patient_id)
  join public.clinic_memberships m on (m.clinic_id, m.user_id) = (p.clinic_id, p.user_id)
  where (a.clinic_id, a.id) = (job.clinic_id, job.appointment_id) and m.role = 'patient'
  on conflict (idempotency_key) do nothing;
$$;

create function private.intake_needs_reminder(target_clinic uuid, target_appointment uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    select submitted_at is null or status = 'changes_requested'
    from public.intake_forms where clinic_id = target_clinic and appointment_id = target_appointment
    order by version desc limit 1
  ), true);
$$;

create or replace function private.record_scheduling_change(
  visit public.appointments, audit_action text, notification public.notification_event_type,
  replace_reminders boolean default false, schedule_reminder boolean default false
)
returns void language plpgsql set search_path = '' as $$
declare
  event_key text;
  job public.notification_jobs;
  scheduled_time timestamptz := statement_timestamp();
begin
  if replace_reminders then
    update public.notification_jobs set status = 'cancelled', processed_at = scheduled_time,
      lease_id = null, lease_expires_at = null, next_attempt_at = null
    where clinic_id = visit.clinic_id and appointment_id = visit.id
      and event_type in ('appointment_reminder', 'intake_reminder')
      and status in ('pending', 'processing') and send_started_at is null;
  end if;

  event_key := visit.id || ':' || visit.notification_revision;

  if notification is not null then
    insert into public.notification_jobs (
      clinic_id, appointment_id, event_type, scheduled_at, idempotency_key,
      appointment_revision, appointment_starts_at
    ) values (
      visit.clinic_id, visit.id, notification, scheduled_time, event_key || ':' || notification,
      visit.notification_revision, visit.starts_at
    ) on conflict (idempotency_key) do nothing returning * into job;
    if found then perform private.record_patient_notification(job); end if;
  end if;

  if schedule_reminder then
    insert into public.notification_jobs (
      clinic_id, appointment_id, event_type, scheduled_at, idempotency_key,
      appointment_revision, appointment_starts_at
    )
    select visit.clinic_id, visit.id, candidate.event_type, visit.starts_at - candidate.lead,
      event_key || ':' || candidate.event_type, visit.notification_revision, visit.starts_at
    from (values
      ('appointment_reminder'::public.notification_event_type, interval '24 hours'),
      ('intake_reminder'::public.notification_event_type, interval '48 hours')
    ) candidate(event_type, lead)
    where visit.starts_at > scheduled_time + candidate.lead
      and (candidate.event_type <> 'intake_reminder'
        or private.intake_needs_reminder(visit.clinic_id, visit.id))
    on conflict (idempotency_key) do nothing;
  end if;

  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (visit.clinic_id, auth.uid(), audit_action, visit.id);
end;
$$;

create function public.claim_notification_jobs(batch_size integer default 5)
returns table (job_id uuid, claim_id uuid, event_type public.notification_event_type)
language plpgsql security definer set search_path = '' as $$
declare
  claimed_at timestamptz := clock_timestamp();
begin
  if batch_size is null or batch_size not between 1 and 10 then
    raise exception using errcode = '22023', message = 'Invalid notification batch size';
  end if;

  with expired as (
    select j.id from public.notification_jobs j
    where j.status = 'processing' and j.lease_expires_at <= claimed_at
    order by j.lease_expires_at, j.id limit 30 for update skip locked
  )
  update public.notification_jobs j
  set status = case when j.send_started_at is not null then 'uncertain'::public.notification_job_status
      when j.attempts >= j.max_attempts then 'failed'::public.notification_job_status
      else 'pending'::public.notification_job_status end,
    last_error = case when j.send_started_at is not null then 'uncertain_send' else 'expired_claim' end,
    processed_at = case when j.send_started_at is not null or j.attempts >= j.max_attempts
      then claimed_at end,
    lease_id = null, lease_expires_at = null, send_started_at = null, next_attempt_at = null
  from expired where j.id = expired.id;

  return query
  with eligible as (
    select j.id from public.notification_jobs j
    where j.status = 'pending' and j.attempts < j.max_attempts
      and greatest(j.scheduled_at, j.next_attempt_at) <= claimed_at
    order by greatest(j.scheduled_at, j.next_attempt_at), j.id limit batch_size for update skip locked
  )
  update public.notification_jobs j set status = 'processing', attempts = j.attempts + 1,
    lease_id = gen_random_uuid(), lease_expires_at = claimed_at + interval '90 seconds'
  from eligible where j.id = eligible.id returning j.id, j.lease_id, j.event_type;
end;
$$;

create function public.begin_notification_send(target_job uuid, claim_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job public.notification_jobs;
  visit public.appointments;
  clinic public.clinics;
  recipient text;
begin
  -- Match appointment/intake lock order. This transaction is the last eligibility check
  -- before dispatch and records a durable send boundary before leaving Postgres.
  select a.* into visit from public.appointments a
  join public.notification_jobs j on (a.clinic_id, a.id) = (j.clinic_id, j.appointment_id)
  where j.id = target_job for update of a;
  select * into job from public.notification_jobs
  where id = target_job and status = 'processing' and lease_id = claim_id
    and send_started_at is null for update;
  if not found or job.lease_expires_at <= clock_timestamp() then return null; end if;

  if job.appointment_revision <> visit.notification_revision
    or (job.event_type in ('appointment_reminder', 'intake_reminder') and (
      job.appointment_starts_at is distinct from visit.starts_at
      or visit.status not in ('scheduled', 'confirmed') or visit.starts_at <= clock_timestamp()
      or (job.event_type = 'intake_reminder'
        and not private.intake_needs_reminder(visit.clinic_id, visit.id))
    ))
    or (job.event_type in ('booking_confirmation', 'appointment_rescheduled')
      and visit.status = 'cancelled')
    or (job.event_type = 'appointment_cancelled' and visit.status <> 'cancelled') then
    update public.notification_jobs set status = 'cancelled', processed_at = clock_timestamp(),
      lease_id = null, lease_expires_at = null, next_attempt_at = null where id = job.id;
    return jsonb_build_object('outcome', 'cancelled');
  end if;

  perform private.record_patient_notification(job);
  select u.email into recipient from public.patients p
  join public.clinic_memberships m on (m.clinic_id, m.user_id) = (p.clinic_id, p.user_id)
  join auth.users u on u.id = m.user_id
  where (p.clinic_id, p.id) = (visit.clinic_id, visit.patient_id)
    and m.role = 'patient' and u.email_confirmed_at is not null and u.deleted_at is null;
  if nullif(btrim(recipient), '') is null then
    update public.notification_jobs set status = 'failed', last_error = 'missing_recipient',
      processed_at = clock_timestamp(), lease_id = null, lease_expires_at = null,
      next_attempt_at = null where id = job.id;
    return jsonb_build_object('outcome', 'failed');
  end if;

  select * into clinic from public.clinics where id = visit.clinic_id;
  update public.notification_jobs set send_started_at = clock_timestamp() where id = job.id;
  return jsonb_build_object('outcome', 'send', 'payload', jsonb_build_object(
    'jobId', job.id, 'eventType', job.event_type, 'recipient', recipient,
    'clinicName', clinic.name, 'clinicId', clinic.id, 'timeZone', clinic.timezone,
    'startsAt', coalesce(job.appointment_starts_at, visit.starts_at)
  ));
end;
$$;

create function public.settle_notification_job(target_job uuid, claim_id uuid, send_outcome text,
  message_id text default null, failure_code text default null)
returns public.notification_job_status language plpgsql security definer set search_path = '' as $$
declare
  job public.notification_jobs;
  finished_at timestamptz;
begin
  if not coalesce(case send_outcome
    when 'accepted' then message_id ~ '^[A-Za-z0-9._:-]{1,255}$' and failure_code is null
    when 'retry' then message_id is null and failure_code in ('provider_throttled', 'invoke_unavailable')
    when 'failed' then message_id is null and failure_code in (
      'invalid_payload', 'recipient_not_allowed', 'provider_rejected'
    )
    when 'uncertain' then message_id is null and failure_code = 'uncertain_send'
    else false end, false) then
    raise exception using errcode = '22023', message = 'Invalid notification outcome';
  end if;
  select * into job from public.notification_jobs where id = target_job and status = 'processing'
    and lease_id = claim_id and send_started_at is not null for update;
  finished_at := clock_timestamp();
  if not found or job.lease_expires_at <= finished_at then return null; end if;
  update public.notification_jobs set
    status = case when send_outcome = 'retry' and attempts < max_attempts
      then 'pending'::public.notification_job_status
      when send_outcome = 'retry' then 'failed'::public.notification_job_status
      else send_outcome::public.notification_job_status end,
    next_attempt_at = case when send_outcome = 'retry' and attempts < max_attempts
      then finished_at + make_interval(secs => least(1800, 60 * (1 << (attempts - 1)))) end,
    processed_at = case when send_outcome <> 'retry' or attempts >= max_attempts then finished_at end,
    accepted_at = case when send_outcome = 'accepted' then finished_at end,
    provider_message_id = message_id, last_error = failure_code,
    lease_id = null, lease_expires_at = null, send_started_at = null
  where id = job.id returning * into job;
  return job.status;
end;
$$;

create function public.mark_patient_notifications_read(target_clinic uuid, target_notification uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
begin
  if not private.has_clinic_role(target_clinic, '{patient}') then
    raise exception using errcode = '42501', message = 'Patient access required';
  end if;
  update public.notifications set read_at = clock_timestamp()
  where clinic_id = target_clinic and user_id = auth.uid() and read_at is null
    and (target_notification is null or id = target_notification);
  get diagnostics changed = row_count;
  if target_notification is not null and changed = 0 and not exists (
    select 1 from public.notifications where clinic_id = target_clinic
      and user_id = auth.uid() and id = target_notification
  ) then
    raise exception using errcode = 'P0002', message = 'Notification unavailable';
  end if;
  return changed;
end;
$$;

revoke all on function private.record_patient_notification(public.notification_jobs),
  private.intake_needs_reminder(uuid, uuid), public.claim_notification_jobs(integer),
  public.begin_notification_send(uuid, uuid),
  public.settle_notification_job(uuid, uuid, text, text, text),
  public.mark_patient_notifications_read(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.claim_notification_jobs(integer),
  public.begin_notification_send(uuid, uuid),
  public.settle_notification_job(uuid, uuid, text, text, text) to service_role;
grant execute on function public.mark_patient_notifications_read(uuid, uuid) to authenticated;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create function private.dispatch_notification_cron()
returns bigint language sql set search_path = '' as $$
  select net.http_post(
    url := rtrim(endpoint.decrypted_secret, '/') || '/functions/v1/dispatch-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json', 'x-notification-worker-secret', token.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 65000
  )
  from vault.decrypted_secrets endpoint cross join vault.decrypted_secrets token
  where endpoint.name = 'notification_dispatch_url' and token.name = 'notification_dispatch_secret'
    and length(token.decrypted_secret) >= 32
    and endpoint.decrypted_secret ~ '^https://[a-z0-9]+\.supabase\.co/?$';
$$;
revoke all on function private.dispatch_notification_cron() from public, anon, authenticated, service_role;

-- Create the definition with enabled=false in the same transaction. An operator enables it
-- only after setting Vault secrets and approving recurring live sends.
select cron.alter_job(
  cron.schedule('dispatch-notifications', '*/5 * * * *', 'select private.dispatch_notification_cron()'),
  active := false
);
