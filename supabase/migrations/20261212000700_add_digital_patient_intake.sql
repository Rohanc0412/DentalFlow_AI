alter type public.intake_status add value 'under_review' after 'submitted';

alter table public.intake_forms
  add column revision integer not null default 1 check (revision > 0),
  add column submitted_at timestamptz,
  add column reviewed_at timestamptz,
  add column correction_request text check (char_length(correction_request) between 1 and 500),
  add unique (clinic_id, id);

update public.intake_forms set submitted_at = created_at where status <> 'draft';

alter table public.tasks
  add column intake_form_id uuid,
  add foreign key (clinic_id, intake_form_id) references public.intake_forms (clinic_id, id),
  add unique (intake_form_id);

-- Staff-only notes need their own policy because the owner already has table-level intake reads.
create table public.intake_review_notes (
  intake_form_id uuid primary key,
  clinic_id uuid not null,
  note text not null check (char_length(note) between 1 and 500),
  foreign key (clinic_id, intake_form_id) references public.intake_forms (clinic_id, id)
);
alter table public.intake_review_notes enable row level security;
revoke all on public.intake_review_notes from public, anon, authenticated;
grant select on public.intake_review_notes to authenticated;
create policy intake_review_notes_staff_read on public.intake_review_notes for select to authenticated
using (private.has_clinic_role(clinic_id, '{staff,admin}'));

drop policy intake_forms_read on public.intake_forms;
create policy intake_forms_read on public.intake_forms for select to authenticated
using (
  (status <> 'draft' and private.has_clinic_role(clinic_id, '{staff,admin}'))
  or (
    private.has_clinic_role(clinic_id, '{patient}') and exists (
      select 1 from public.patients patient
      where patient.clinic_id = intake_forms.clinic_id and patient.id = intake_forms.patient_id
        and patient.user_id = (select auth.uid())
    )
  )
);

-- The latest visible version is selected before filtering so superseded reviews do not reappear.
create view public.latest_intake_forms with (security_invoker = true) as
select distinct on (intake.clinic_id, intake.appointment_id)
  intake.id, intake.clinic_id, intake.appointment_id, intake.status, intake.version,
  intake.submitted_at, intake.form_data, patient.name as patient_name,
  appointment.starts_at, service.name as service_name
from public.intake_forms intake
join public.patients patient on patient.clinic_id = intake.clinic_id and patient.id = intake.patient_id
join public.appointments appointment
  on appointment.clinic_id = intake.clinic_id and appointment.id = intake.appointment_id
left join public.services service
  on service.clinic_id = appointment.clinic_id and service.id = appointment.service_id
order by intake.clinic_id, intake.appointment_id, intake.version desc;
revoke all on public.latest_intake_forms from public, anon, authenticated;
grant select on public.latest_intake_forms to authenticated;

-- Authenticated clients can invoke workflow RPCs directly. Repeat the bounded Zod field contract
-- here so neither direct calls nor a stale API snapshot can submit incomplete data.
create function private.valid_intake_data(form jsonb, complete boolean)
returns boolean
language plpgsql stable
set search_path = ''
as $validation$
declare
  field record;
  field_value text;
  max_length integer;
begin
  if jsonb_typeof(form) is distinct from 'object' or octet_length(form::text) > 16384 then
    return false;
  end if;
  if complete and (
    not form ?& array['fullName', 'birthDate', 'email', 'phone', 'visitReason', 'dentalHistory',
      'emergencyName', 'emergencyRelationship', 'emergencyPhone', 'accurate', 'fictional']
    or form -> 'accurate' <> 'true'::jsonb or form -> 'fictional' <> 'true'::jsonb
  ) then
    return false;
  end if;

  for field in select key, value from jsonb_each(form) loop
    if field.key in ('accurate', 'fictional') then
      if jsonb_typeof(field.value) <> 'boolean' then return false; end if;
      continue;
    end if;
    max_length := case
      when field.key in ('fullName', 'emergencyName') then 100
      when field.key = 'emergencyRelationship' then 60
      when field.key = 'email' then 254
      when field.key in ('phone', 'emergencyPhone') then 26
      when field.key = 'birthDate' then 10
      when field.key in ('visitReason', 'dentalHistory', 'allergies', 'medications', 'medicalHistory')
        then 400
      else 0
    end;
    field_value := regexp_replace(field.value #>> '{}', '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if jsonb_typeof(field.value) <> 'string'
      or char_length(field_value) not between 1 and max_length then return false; end if;
    if field.key = 'email' and field_value !~
      $email$^(?:[A-Za-z0-9_'+-]+[.])*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*[.])+[A-Za-z]{2,}$$email$ then
      return false;
    end if;
    if field.key in ('phone', 'emergencyPhone') and (
      field_value !~ '^[+]?[0-9][0-9 ()-]{5,23}[0-9]$'
      or char_length(regexp_replace(field_value, '[^0-9]', '', 'g')) not between 7 and 15
    ) then return false; end if;
    if field.key = 'birthDate' and (
      field_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or not pg_input_is_valid(field_value, 'date') or field_value < '1900-01-01'
      or field_value > to_char(now() at time zone 'UTC', 'YYYY-MM-DD')
    ) then return false; end if;
  end loop;
  return true;
end;
$validation$;

create function private.intake_eligible(visit public.appointments)
returns boolean
language sql volatile
set search_path = ''
as $$
  select visit.status in ('scheduled', 'confirmed', 'checked_in') and visit.ends_at > clock_timestamp();
$$;

create function public.write_patient_intake(
  target_clinic uuid, target_appointment uuid, intake_action text,
  target_intake uuid default null, expected_revision integer default null,
  input_data jsonb default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  visit public.appointments;
  intake public.intake_forms;
begin
  if private.scheduling_role(target_clinic) <> 'patient' then
    raise exception using errcode = '42501', message = 'Patient access required';
  end if;

  -- Use the same appointment lock as cancellation and rescheduling. It also serializes
  -- creation, revision changes, and review even before an intake row exists.
  select appointment.* into visit from public.appointments appointment
  join public.patients patient on patient.clinic_id = appointment.clinic_id
    and patient.id = appointment.patient_id
  where appointment.clinic_id = target_clinic and appointment.id = target_appointment
    and patient.user_id = auth.uid()
  for update of appointment;
  if not found then raise exception using errcode = 'P0002', message = 'Appointment unavailable'; end if;

  select * into intake from public.intake_forms
  where clinic_id = target_clinic and appointment_id = visit.id
  order by version desc limit 1;

  if intake_action = 'create' then
    if intake.id is not null then return intake.id; end if;
    if not private.intake_eligible(visit) then
      raise exception using errcode = '40001', message = 'Appointment is closed to intake';
    end if;
    if not private.valid_intake_data(input_data, false) then
      raise exception using errcode = '22023', message = 'Invalid intake data';
    end if;
    insert into public.intake_forms (clinic_id, appointment_id, patient_id, form_data)
    values (visit.clinic_id, visit.id, visit.patient_id, input_data) returning id into target_intake;
    return target_intake;
  end if;

  if target_intake is null or not exists (
    select 1 from public.intake_forms where id = target_intake and clinic_id = target_clinic
      and appointment_id = visit.id
  ) then raise exception using errcode = 'P0002', message = 'Intake unavailable'; end if;
  if intake.id <> target_intake or intake.revision is distinct from expected_revision then
    raise exception using errcode = '40001', message = 'Intake changed';
  end if;
  if intake_action = 'submit' and intake.status = 'submitted' then return intake.id; end if;
  if not private.intake_eligible(visit) then
    raise exception using errcode = '40001', message = 'Appointment is closed to intake';
  end if;

  case intake_action
    when 'save' then
      if intake.status not in ('draft', 'changes_requested') then
        raise exception using errcode = '40001', message = 'Intake is read-only';
      end if;
      if not private.valid_intake_data(input_data, false) then
        raise exception using errcode = '22023', message = 'Invalid intake data';
      end if;
      if intake.status = 'changes_requested' then
        insert into public.intake_forms (clinic_id, appointment_id, patient_id, version, form_data)
        values (visit.clinic_id, visit.id, visit.patient_id, intake.version + 1, input_data)
        returning id into target_intake;
      else
        update public.intake_forms set form_data = input_data, revision = revision + 1
        where id = intake.id;
      end if;
    when 'submit' then
      if intake.status <> 'draft' then
        raise exception using errcode = '40001', message = 'Intake is read-only';
      end if;
      if not private.valid_intake_data(intake.form_data, true) then
        raise exception using errcode = '22023', message = 'Incomplete intake data';
      end if;
      update public.intake_forms set status = 'submitted', submitted_at = clock_timestamp()
      where id = intake.id;
      insert into public.tasks (clinic_id, title, intake_form_id)
      values (visit.clinic_id, 'Review patient intake', intake.id);
      insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
      values (visit.clinic_id, auth.uid(), 'intake_submitted', intake.id);
    else
      raise exception using errcode = '22023', message = 'Invalid intake action';
  end case;
  return target_intake;
end;
$$;

create function public.review_patient_intake(
  target_clinic uuid, target_intake uuid, expected_revision integer, review_action text,
  patient_correction text default null, private_note text default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  visit public.appointments;
  intake public.intake_forms;
  next_status public.intake_status;
  clean_correction text;
  clean_note text;
begin
  perform private.scheduling_staff(target_clinic);
  select appointment.* into visit from public.appointments appointment
  join public.intake_forms form on form.clinic_id = appointment.clinic_id
    and form.appointment_id = appointment.id
  where form.clinic_id = target_clinic and form.id = target_intake and form.status <> 'draft'
  for update of appointment;
  if not found then raise exception using errcode = 'P0002', message = 'Intake unavailable'; end if;

  select * into intake from public.intake_forms
  where clinic_id = target_clinic and appointment_id = visit.id
  order by version desc limit 1;
  if intake.id <> target_intake or intake.revision is distinct from expected_revision
    or intake.status not in ('submitted', 'under_review') then
    raise exception using errcode = '40001', message = 'Intake changed or is read-only';
  end if;

  clean_correction := regexp_replace(patient_correction, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  clean_note := regexp_replace(private_note, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  if (clean_note is not null and char_length(clean_note) not between 1 and 500)
    or (patient_correction is not null and review_action is distinct from 'request_changes')
    or (review_action = 'start_review' and private_note is not null) then
    raise exception using errcode = '22023', message = 'Invalid review note';
  end if;
  case review_action
    when 'start_review' then
      if intake.status <> 'submitted' then
        raise exception using errcode = '40001', message = 'Intake is already under review';
      end if;
      next_status := 'under_review';
    when 'request_changes' then
      if not private.intake_eligible(visit) then
        raise exception using errcode = '40001', message = 'Appointment is closed to intake';
      end if;
      if clean_correction is null or char_length(clean_correction) not between 1 and 500 then
        raise exception using errcode = '22023', message = 'A correction request is required';
      end if;
      next_status := 'changes_requested';
    when 'approve' then
      if not private.valid_intake_data(intake.form_data, true) then
        raise exception using errcode = '22023', message = 'Incomplete intake data';
      end if;
      next_status := 'approved';
    else
      raise exception using errcode = '22023', message = 'Invalid review action';
  end case;

  update public.intake_forms set
    status = next_status, revision = revision + 1, correction_request = clean_correction,
    reviewed_at = case when next_status <> 'under_review' then clock_timestamp() end
  where id = intake.id;

  if next_status <> 'under_review' then
    update public.tasks set status = 'completed' where clinic_id = visit.clinic_id
      and intake_form_id = intake.id and status in ('open', 'in_progress');
    if clean_note is not null then
      insert into public.intake_review_notes (intake_form_id, clinic_id, note)
      values (intake.id, visit.clinic_id, clean_note);
    end if;
  end if;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (visit.clinic_id, auth.uid(), 'intake_' || next_status, intake.id);
  return intake.id;
end;
$$;

revoke all on function private.valid_intake_data(jsonb, boolean),
  private.intake_eligible(public.appointments) from public, anon, authenticated;
revoke all on function public.write_patient_intake(uuid, uuid, text, uuid, integer, jsonb),
  public.review_patient_intake(uuid, uuid, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.write_patient_intake(uuid, uuid, text, uuid, integer, jsonb),
  public.review_patient_intake(uuid, uuid, integer, text, text, text) to authenticated;
