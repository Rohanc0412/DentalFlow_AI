create type public.task_category as enum (
  'general', 'intake_incomplete', 'intake_review', 'intake_correction',
  'extraction_review', 'extraction_failure', 'assistance', 'notification_failure'
);

alter table public.tasks
  add column category public.task_category not null default 'general',
  add column patient_id uuid,
  add column appointment_id uuid,
  add column document_id uuid,
  add column source_key text,
  add column notes text check (length(notes) <= 1000),
  add column revision integer not null default 0,
  add column completed_at timestamptz,
  add foreign key (clinic_id, patient_id) references public.patients (clinic_id, id)
    on delete set null (patient_id),
  add foreign key (clinic_id, appointment_id, patient_id)
    references public.appointments (clinic_id, id, patient_id) on delete set null (appointment_id),
  add foreign key (clinic_id, document_id) references public.documents (clinic_id, id)
    on delete set null (document_id),
  add unique (clinic_id, source_key);

create index tasks_clinic_created_at_idx on public.tasks (clinic_id, created_at desc, id);
create index tasks_clinic_assignee_idx on public.tasks (clinic_id, assigned_to, status);
create index tasks_clinic_patient_idx on public.tasks (clinic_id, patient_id, created_at desc);

-- The original intake and extraction workflows keep ownership of their review tasks.
create function private.prepare_administrative_task()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
  end if;
  if new.status = 'completed' and
    (tg_op = 'INSERT' or old.status is distinct from new.status) then
    new.completed_at := clock_timestamp();
  end if;
  if new.category = 'general' and new.intake_form_id is not null then
    new.category := 'intake_review';
    select patient_id, appointment_id into new.patient_id, new.appointment_id
    from public.intake_forms where clinic_id = new.clinic_id and id = new.intake_form_id;
  elsif new.category = 'general' and new.extraction_id is not null then
    new.category := 'extraction_review';
    new.priority := 'high';
    select d.patient_id, d.id into new.patient_id, new.document_id
    from public.ai_extractions e join public.documents d
      on (d.clinic_id, d.id) = (e.clinic_id, e.document_id)
    where e.clinic_id = new.clinic_id and e.id = new.extraction_id;
  end if;
  return new;
end;
$$;
create trigger prepare_administrative_task before insert or update on public.tasks
for each row execute function private.prepare_administrative_task();

update public.tasks set category = 'general'
where intake_form_id is not null or extraction_id is not null;

create function private.sync_appointment_tasks()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.tasks set status = 'cancelled'
    where (clinic_id, appointment_id) = (old.clinic_id, old.id)
      and category <> 'general' and status in ('open', 'in_progress');
    return old;
  end if;
  if new.status in ('scheduled', 'confirmed', 'checked_in')
    and not exists (
      select 1 from public.intake_forms f where (f.clinic_id, f.appointment_id) = (new.clinic_id, new.id)
        and f.status in ('submitted', 'under_review', 'approved', 'changes_requested')
    ) then
    insert into public.tasks (clinic_id, patient_id, appointment_id, category, title, source_key, due_at)
    values (new.clinic_id, new.patient_id, new.id, 'intake_incomplete',
      'Follow up on incomplete intake', 'incomplete:' || new.id, new.starts_at)
    on conflict (clinic_id, source_key) do update set due_at = excluded.due_at
    where tasks.status in ('open', 'in_progress') and tasks.due_at is distinct from excluded.due_at;
  elsif new.status in ('cancelled', 'completed', 'no_show') then
    update public.tasks set status = 'cancelled'
    where (clinic_id, appointment_id) = (new.clinic_id, new.id)
      and category in ('intake_incomplete', 'intake_correction') and status in ('open', 'in_progress');
  end if;
  return null;
end;
$$;
create trigger sync_appointment_tasks after insert or update of status, starts_at on public.appointments
for each row execute function private.sync_appointment_tasks();
create trigger close_removed_appointment_tasks before delete on public.appointments
for each row execute function private.sync_appointment_tasks();

create function private.sync_intake_follow_up_tasks()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('submitted', 'approved') then
    update public.tasks set status = 'completed'
    where (clinic_id, appointment_id) = (new.clinic_id, new.appointment_id)
      and category in ('intake_incomplete', 'intake_correction') and status in ('open', 'in_progress');
  elsif new.status = 'changes_requested' then
    insert into public.tasks (clinic_id, patient_id, appointment_id, category, title, priority,
      source_key, due_at)
    select new.clinic_id, new.patient_id, new.appointment_id, 'intake_correction',
      'Follow up on intake corrections', 'high', 'intake-correction:' || new.id, a.starts_at
    from public.appointments a where (a.clinic_id, a.id) = (new.clinic_id, new.appointment_id)
    on conflict (clinic_id, source_key) do nothing;
  end if;
  return null;
end;
$$;
create trigger sync_intake_follow_up_tasks after insert or update of status on public.intake_forms
for each row execute function private.sync_intake_follow_up_tasks();

create function private.sync_extraction_failure_task()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'failed' then
    insert into public.tasks (clinic_id, patient_id, document_id, category, title, priority, source_key)
    select new.clinic_id, d.patient_id, d.id, 'extraction_failure',
      'Investigate failed document processing', 'high', 'document-job:' || new.id
    from public.documents d where (d.clinic_id, d.id) = (new.clinic_id, new.document_id)
    on conflict (clinic_id, source_key) do nothing;
  elsif new.status = 'succeeded' then
    update public.tasks set status = 'completed'
    where (clinic_id, document_id) = (new.clinic_id, new.document_id)
      and category = 'extraction_failure' and status in ('open', 'in_progress');
  end if;
  return null;
end;
$$;
create trigger sync_extraction_failure_task after insert or update of status on public.document_jobs
for each row execute function private.sync_extraction_failure_task();

create function private.close_removed_document_tasks()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set status = 'cancelled'
  where (clinic_id, document_id) = (old.clinic_id, old.id)
    and category = 'extraction_failure' and status in ('open', 'in_progress');
  return old;
end;
$$;
create trigger close_removed_document_tasks before delete on public.documents
for each row execute function private.close_removed_document_tasks();

create function private.sync_notification_failure_task()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.tasks set status = 'cancelled'
    where clinic_id = old.clinic_id and source_key = 'notification:' || old.id
      and status in ('open', 'in_progress');
    return old;
  end if;
  if new.status in ('failed', 'uncertain') then
    insert into public.tasks (clinic_id, patient_id, appointment_id, category, title, priority, source_key)
    select new.clinic_id, a.patient_id, a.id, 'notification_failure',
      'Investigate notification outcome', 'high', 'notification:' || new.id
    from public.appointments a where (a.clinic_id, a.id) = (new.clinic_id, new.appointment_id)
    on conflict (clinic_id, source_key) do nothing;
  elsif new.status in ('accepted', 'delivered', 'cancelled') then
    update public.tasks set status = 'completed'
    where clinic_id = new.clinic_id and source_key = 'notification:' || new.id
      and status in ('open', 'in_progress');
  end if;
  return null;
end;
$$;
create trigger sync_notification_failure_task after insert or update of status or delete on public.notification_jobs
for each row execute function private.sync_notification_failure_task();

-- Backfill active existing work while retaining the original review task IDs.
insert into public.tasks (clinic_id, patient_id, appointment_id, category, title, source_key, due_at)
select a.clinic_id, a.patient_id, a.id, 'intake_incomplete', 'Follow up on incomplete intake',
  'incomplete:' || a.id, a.starts_at
from public.appointments a
where a.status in ('scheduled', 'confirmed', 'checked_in')
  and not exists (select 1 from public.intake_forms f where f.clinic_id = a.clinic_id
    and f.appointment_id = a.id and f.status <> 'draft')
on conflict (clinic_id, source_key) do nothing;

insert into public.tasks (clinic_id, patient_id, appointment_id, category, title, priority, source_key, due_at)
select a.clinic_id, a.patient_id, a.id, 'intake_correction', 'Follow up on intake corrections',
  'high', 'intake-correction:' || f.id, a.starts_at
from public.appointments a join public.intake_forms f
  on (f.clinic_id, f.appointment_id) = (a.clinic_id, a.id)
where a.status in ('scheduled', 'confirmed', 'checked_in') and f.status = 'changes_requested'
  and not exists (select 1 from public.intake_forms newer where newer.clinic_id = f.clinic_id
    and newer.appointment_id = f.appointment_id and newer.version > f.version)
on conflict (clinic_id, source_key) do nothing;

insert into public.tasks (clinic_id, patient_id, document_id, category, title, priority, source_key)
select j.clinic_id, d.patient_id, d.id, 'extraction_failure',
  'Investigate failed document processing', 'high', 'document-job:' || j.id
from public.document_jobs j join public.documents d
  on (d.clinic_id, d.id) = (j.clinic_id, j.document_id)
where j.status = 'failed' and d.storage_state = 'ready' and d.processing_status = 'failed'
  and not exists (select 1 from public.ai_extractions e where (e.clinic_id, e.document_id) = (d.clinic_id, d.id))
on conflict (clinic_id, source_key) do nothing;

insert into public.tasks (clinic_id, patient_id, appointment_id, category, title, priority, source_key)
select a.clinic_id, a.patient_id, a.id, 'notification_failure',
  'Investigate notification outcome', 'high', 'notification:' || j.id
from public.notification_jobs j join public.appointments a
  on (a.clinic_id, a.id) = (j.clinic_id, j.appointment_id)
where j.status in ('failed', 'uncertain')
on conflict (clinic_id, source_key) do nothing;

create function public.request_clinic_assistance(target_clinic uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare patient uuid;
begin
  select p.id into patient from public.patients p
  where p.clinic_id = target_clinic and p.user_id = (select auth.uid())
    and private.has_clinic_role(target_clinic, '{patient}');
  if not found then raise exception using errcode = '42501', message = 'Clinic access denied'; end if;
  -- One active request per patient, with repeat requests still possible after resolution.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(patient::text, 0));
  insert into public.tasks (clinic_id, patient_id, category, title)
  select target_clinic, patient, 'assistance', 'Respond to patient assistance request'
  where not exists (select 1 from public.tasks where clinic_id = target_clinic
    and patient_id = patient and category = 'assistance' and status in ('open', 'in_progress'));
end;
$$;

create function public.list_task_assignees(target_clinic uuid)
returns table (id uuid, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.scheduling_staff(target_clinic);
  return query select p.id, p.name
    from public.clinic_memberships m join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id and u.email_confirmed_at is not null
    where m.clinic_id = target_clinic and m.role in ('staff', 'admin')
    order by p.name, p.id limit 250;
end;
$$;

create function public.manage_administrative_task(
  target_clinic uuid, task_title text, task_priority public.task_priority, task_status public.task_status,
  target_task uuid default null, expected_revision integer default null, assignee uuid default null,
  deadline timestamptz default null, task_notes text default null, target_patient uuid default null
) returns public.tasks
language plpgsql security definer set search_path = '' as $$
declare
  item public.tasks;
  action text;
begin
  perform private.scheduling_staff(target_clinic);
  if task_title is null or length(btrim(task_title)) not between 1 and 120 or length(task_notes) > 1000
    or task_priority is null or task_status is null
    or (deadline is not null and (not isfinite(deadline) or extract(year from deadline) not between 2000 and 2100))
    then raise exception using errcode = '22023', message = 'Invalid task details';
  end if;
  if assignee is not null then
    perform 1 from public.clinic_memberships m join auth.users u on u.id = m.user_id
    where m.clinic_id = target_clinic and m.user_id = assignee and m.role in ('staff', 'admin')
      and u.email_confirmed_at is not null for share of m;
    if not found then raise exception using errcode = '22023', message = 'Invalid assignee'; end if;
  end if;

  if target_task is null then
    if task_status <> 'open' then raise exception using errcode = '22023', message = 'New tasks must be open'; end if;
    if target_patient is not null and not exists (select 1 from public.patients
      where clinic_id = target_clinic and id = target_patient)
      then raise exception using errcode = 'P0002', message = 'Patient unavailable'; end if;
    insert into public.tasks (clinic_id, patient_id, title, priority, assigned_to, due_at, notes)
    values (target_clinic, target_patient, btrim(task_title), task_priority, assignee, deadline, task_notes)
    returning * into item;
    action := 'task.created';
  else
    select * into item from public.tasks where clinic_id = target_clinic and id = target_task for update;
    if not found then raise exception using errcode = 'P0002', message = 'Task unavailable'; end if;
    if item.revision is distinct from expected_revision or item.status in ('completed', 'cancelled')
      or (task_status = 'open' and item.status <> 'open')
      or (task_status = 'completed' and item.status <> 'in_progress')
      or (task_status in ('completed', 'cancelled') and item.category in (
        'intake_incomplete', 'intake_review', 'intake_correction', 'extraction_review'
      ))
      then raise exception using errcode = '40001', message = 'Task changed or transition unavailable'; end if;
    action := case when task_status <> item.status then 'task.' || task_status else 'task.updated' end;
    if assignee is distinct from item.assigned_to then
      insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
      values (target_clinic, auth.uid(), 'task.assignment_changed', item.id);
    end if;
    update public.tasks set title = case when item.category = 'general' then btrim(task_title) else item.title end,
      priority = task_priority, status = task_status, assigned_to = assignee, due_at = deadline, notes = task_notes
    where id = item.id returning * into item;
  end if;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (target_clinic, auth.uid(), action, item.id);
  return item;
end;
$$;

revoke all on function private.prepare_administrative_task(), private.sync_appointment_tasks(),
  private.sync_intake_follow_up_tasks(), private.sync_extraction_failure_task(),
  private.close_removed_document_tasks(), private.sync_notification_failure_task()
from public, anon, authenticated;
revoke all on function public.list_task_assignees(uuid), public.request_clinic_assistance(uuid),
  public.manage_administrative_task(uuid, text, public.task_priority,
    public.task_status, uuid, integer, uuid, timestamptz, text, uuid) from public, anon, authenticated;
grant execute on function public.list_task_assignees(uuid), public.request_clinic_assistance(uuid),
  public.manage_administrative_task(uuid, text, public.task_priority,
    public.task_status, uuid, integer, uuid, timestamptz, text, uuid) to authenticated;
