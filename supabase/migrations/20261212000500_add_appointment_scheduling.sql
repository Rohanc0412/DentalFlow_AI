-- The original tenant foreign keys and half-open exclusion constraint remain authoritative.
create index availability_clinic_provider_starts_at_idx
  on public.availability (clinic_id, provider_id, starts_at);

create function private.scheduling_role(target_clinic uuid)
returns public.clinic_role
language plpgsql stable
set search_path = ''
as $$
declare
  viewer_role public.clinic_role;
begin
  select role into viewer_role from public.clinic_memberships
  where clinic_id = target_clinic and user_id = auth.uid();
  if viewer_role is null or not exists (
    select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null
  ) then
    raise exception using errcode = '42501', message = 'Clinic access denied';
  end if;
  return viewer_role;
end;
$$;

create function private.scheduling_staff(target_clinic uuid)
returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if private.scheduling_role(target_clinic) not in ('staff', 'admin') then
    raise exception using errcode = '42501', message = 'Staff access required';
  end if;
end;
$$;

-- Provider row locks serialize availability mutations with bookings, even between API requests.
create function private.lock_scheduling_provider(target_clinic uuid, target_provider uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.providers
  where clinic_id = target_clinic and id = target_provider
  for no key update;
  if not found then
    raise exception using errcode = '22023', message = 'Provider unavailable';
  end if;
end;
$$;

create function public.save_scheduling_service(
  target_clinic uuid, service_name text, service_minutes integer, service_active boolean,
  target_service uuid default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  saved_id uuid;
begin
  perform private.scheduling_staff(target_clinic);
  if service_name is null or char_length(btrim(service_name)) not between 1 and 100
    or service_minutes is null or service_minutes not between 1 and 720
    or service_active is null then
    raise exception using errcode = '22023', message = 'Invalid service';
  end if;

  if target_service is null then
    insert into public.services (clinic_id, name, duration_minutes, active)
    values (target_clinic, btrim(service_name), service_minutes, service_active)
    returning id into saved_id;
  else
    update public.services set
      name = btrim(service_name), duration_minutes = service_minutes, active = service_active
    where clinic_id = target_clinic and id = target_service
    returning id into saved_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'Service unavailable';
    end if;
  end if;
  return saved_id;
end;
$$;

create function public.manage_provider_availability(
  target_clinic uuid, target_provider uuid, window_action text, target_window uuid default null,
  window_start timestamptz default null, window_end timestamptz default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.scheduling_staff(target_clinic);
  perform private.lock_scheduling_provider(target_clinic, target_provider);

  if window_action in ('create', 'update') then
    if window_start is null or window_end is null
      or not isfinite(window_start) or not isfinite(window_end)
      or window_start <= statement_timestamp() or window_start >= window_end
      or window_end - window_start > interval '25 hours' then
      raise exception using errcode = '22023', message = 'Invalid availability window';
    end if;
  elsif window_action is distinct from 'delete' then
    raise exception using errcode = '22023', message = 'Invalid availability action';
  end if;

  case window_action
    when 'create' then
      insert into public.availability (clinic_id, provider_id, starts_at, ends_at)
      values (target_clinic, target_provider, window_start, window_end)
      returning id into target_window;
    when 'update' then
      update public.availability set starts_at = window_start, ends_at = window_end
      where id = target_window and clinic_id = target_clinic and provider_id = target_provider
        and starts_at > statement_timestamp()
      returning id into target_window;
    when 'delete' then
      delete from public.availability
      where id = target_window and clinic_id = target_clinic and provider_id = target_provider
        and ends_at > statement_timestamp()
      returning id into target_window;
  end case;

  if target_window is null then
    raise exception using errcode = 'P0002', message = 'Availability window unavailable';
  end if;

  if exists (
    select 1 from public.appointments appointment
    where appointment.clinic_id = target_clinic and appointment.provider_id = target_provider
      and appointment.ends_at > statement_timestamp()
      and appointment.status in ('scheduled', 'confirmed', 'checked_in')
      and not exists (
        select 1 from public.availability working_window
        where working_window.clinic_id = target_clinic and working_window.provider_id = target_provider
          and working_window.starts_at <= appointment.starts_at and working_window.ends_at >= appointment.ends_at
      )
  ) then
    raise exception using errcode = '23P01', message = 'An existing appointment requires this window';
  end if;
  return target_window;
end;
$$;

create function public.available_appointment_slots(
  target_clinic uuid, target_provider uuid, target_service uuid, local_day date,
  replacing_appointment uuid default null
)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  viewer_role public.clinic_role := private.scheduling_role(target_clinic);
  clinic_zone text;
  day_start timestamptz;
  day_end timestamptz;
  visit_duration interval;
begin
  select timezone into clinic_zone from public.clinics where id = target_clinic;
  if local_day is null or local_day not between date '2000-01-01' and date '2100-12-31' then
    raise exception using errcode = '22023', message = 'Invalid clinic date';
  end if;
  day_start := local_day::timestamp at time zone clinic_zone;
  day_end := (local_day + 1)::timestamp at time zone clinic_zone;

  if not exists (select 1 from public.providers where clinic_id = target_clinic and id = target_provider) then
    raise exception using errcode = '22023', message = 'Provider unavailable';
  end if;
  select make_interval(mins => duration_minutes) into visit_duration
  from public.services where clinic_id = target_clinic and id = target_service and active;
  if not found then
    raise exception using errcode = '22023', message = 'Service unavailable';
  end if;

  if replacing_appointment is not null and not exists (
    select 1 from public.appointments appointment
    join public.patients patient on patient.clinic_id = appointment.clinic_id
      and patient.id = appointment.patient_id
    where appointment.clinic_id = target_clinic and appointment.id = replacing_appointment
      and appointment.provider_id = target_provider and appointment.service_id = target_service
      and appointment.status in ('scheduled', 'confirmed')
      and (viewer_role in ('staff', 'admin') or patient.user_id = auth.uid())
  ) then
    raise exception using errcode = 'P0002', message = 'Appointment unavailable';
  end if;

  -- Step through actual elapsed time so repeated DST hours yield distinct instants.
  return query
  select distinct slot.start_time, slot.start_time + visit_duration
  from public.availability working_window
  cross join lateral generate_series(
    working_window.starts_at + interval '15 minutes' * ceil(
      extract(epoch from greatest(day_start - working_window.starts_at, interval '0')) / 900
    )::double precision,
    least(working_window.ends_at - visit_duration, day_end),
    interval '15 minutes'
  ) slot(start_time)
  where working_window.clinic_id = target_clinic and working_window.provider_id = target_provider
    and working_window.ends_at > day_start and working_window.starts_at < day_end
    and slot.start_time < day_end and slot.start_time > statement_timestamp()
    and not exists (
      select 1 from public.appointments appointment
      where appointment.clinic_id = target_clinic and appointment.provider_id = target_provider
        and appointment.status in ('scheduled', 'confirmed', 'checked_in')
        and appointment.id is distinct from replacing_appointment
        and tstzrange(appointment.starts_at, appointment.ends_at, '[)')
          && tstzrange(slot.start_time, slot.start_time + visit_duration, '[)')
    )
  order by slot.start_time;
end;
$$;

create function private.scheduling_end_time(
  target_clinic uuid, target_provider uuid, target_service uuid, requested_start timestamptz
)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  requested_end timestamptz;
begin
  perform private.lock_scheduling_provider(target_clinic, target_provider);
  if requested_start is null or not isfinite(requested_start)
    or requested_start >= '2101-01-01 UTC'::timestamptz then
    raise exception using errcode = '22023', message = 'Invalid appointment time';
  end if;

  -- Lock the service while deriving duration so catalog changes cannot race the write.
  select requested_start + make_interval(mins => duration_minutes) into requested_end
  from public.services where clinic_id = target_clinic and id = target_service and active
  for share;
  if not found then
    raise exception using errcode = '22023', message = 'Service unavailable';
  end if;
  if requested_start <= clock_timestamp() then
    raise exception using errcode = '22023', message = 'Invalid appointment time';
  end if;

  if not exists (
    select 1 from public.availability
    where clinic_id = target_clinic and provider_id = target_provider
      and starts_at <= requested_start and ends_at >= requested_end
      and mod(extract(epoch from requested_start - starts_at), 900) = 0
  ) then
    raise exception using errcode = '22023', message = 'Time is outside provider availability';
  end if;
  return requested_end;
end;
$$;

create function private.record_scheduling_change(
  visit public.appointments, audit_action text, notification public.notification_event_type,
  replace_reminders boolean default false, schedule_reminder boolean default false
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  event_key uuid := gen_random_uuid();
begin
  if replace_reminders then
    update public.notification_jobs set status = 'cancelled'
    where clinic_id = visit.clinic_id and appointment_id = visit.id
      and event_type in ('appointment_reminder', 'intake_reminder')
      and status in ('pending', 'processing');
  end if;

  if notification is not null then
    insert into public.notification_jobs (
      clinic_id, appointment_id, event_type, scheduled_at, idempotency_key
    ) values (
      visit.clinic_id, visit.id, notification, statement_timestamp(), event_key || ':' || notification
    );
  end if;

  if schedule_reminder and visit.starts_at > statement_timestamp() + interval '24 hours' then
    insert into public.notification_jobs (
      clinic_id, appointment_id, event_type, scheduled_at, idempotency_key
    ) values (
      visit.clinic_id, visit.id, 'appointment_reminder', visit.starts_at - interval '24 hours',
      event_key || ':appointment_reminder'
    );
  end if;

  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (visit.clinic_id, auth.uid(), audit_action, visit.id);
end;
$$;

create function public.book_appointment(
  target_clinic uuid, target_provider uuid, target_service uuid, requested_start timestamptz,
  staff_patient uuid default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  viewer_role public.clinic_role := private.scheduling_role(target_clinic);
  patient_id uuid;
  visit public.appointments;
begin
  if viewer_role = 'patient' and staff_patient is not null then
    raise exception using errcode = '42501', message = 'Patient identity comes from the session';
  end if;

  select patient.id into patient_id from public.patients patient
  where patient.clinic_id = target_clinic and
    case when viewer_role = 'patient' then patient.user_id = auth.uid()
         else patient.id = staff_patient end;
  if not found then
    raise exception using errcode = 'P0002', message = 'Patient unavailable';
  end if;

  insert into public.appointments (
    clinic_id, patient_id, provider_id, service_id, starts_at, ends_at
  ) values (
    target_clinic, patient_id, target_provider, target_service, requested_start,
    private.scheduling_end_time(target_clinic, target_provider, target_service, requested_start)
  ) returning * into visit;

  perform private.record_scheduling_change(visit, 'appointment_booked', 'booking_confirmation', false, true);
  return visit.id;
end;
$$;

create function public.change_appointment(
  target_clinic uuid, target_appointment uuid, appointment_action text,
  requested_start timestamptz default null, requested_status public.appointment_status default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  viewer_role public.clinic_role := private.scheduling_role(target_clinic);
  visit public.appointments;
  requested_end timestamptz;
begin
  select appointment.* into visit from public.appointments appointment
  join public.patients patient on patient.clinic_id = appointment.clinic_id
    and patient.id = appointment.patient_id
  where appointment.clinic_id = target_clinic and appointment.id = target_appointment
    and (viewer_role in ('staff', 'admin') or patient.user_id = auth.uid())
  for update of appointment;

  if not found then
    raise exception using errcode = 'P0002', message = 'Appointment unavailable';
  end if;

  case appointment_action
    when 'reschedule' then
      if visit.status not in ('scheduled', 'confirmed') or visit.starts_at <= clock_timestamp() then
        raise exception using errcode = '23P01', message = 'Appointment cannot be rescheduled';
      end if;
      if requested_start = visit.starts_at then
        return visit.id;
      end if;
      requested_end := private.scheduling_end_time(
        target_clinic, visit.provider_id, visit.service_id, requested_start
      );
      if visit.starts_at <= clock_timestamp() then
        raise exception using errcode = '23P01', message = 'Appointment can no longer be rescheduled';
      end if;
      update public.appointments set starts_at = requested_start, ends_at = requested_end
      where id = visit.id returning * into visit;
      perform private.record_scheduling_change(
        visit, 'appointment_rescheduled', 'appointment_rescheduled', true, true
      );
    when 'cancel' then
      if visit.status = 'cancelled' then
        return visit.id;
      end if;
      if visit.status not in ('scheduled', 'confirmed')
        or (viewer_role = 'patient' and visit.starts_at <= clock_timestamp()) then
        raise exception using errcode = '23P01', message = 'Appointment cannot be cancelled';
      end if;
      update public.appointments set status = 'cancelled' where id = visit.id returning * into visit;
      perform private.record_scheduling_change(visit, 'appointment_cancelled', 'appointment_cancelled', true);
    when 'status' then
      if viewer_role = 'patient' then
        raise exception using errcode = '42501', message = 'Staff access required';
      end if;
      if requested_status is null or not (
        (visit.status = 'scheduled' and requested_status = 'confirmed')
        or (visit.status = 'confirmed' and requested_status = 'checked_in')
        or (visit.status = 'checked_in' and requested_status = 'completed')
        or (visit.status in ('scheduled', 'confirmed') and requested_status = 'no_show'
          and visit.starts_at <= clock_timestamp())
      ) then
        raise exception using errcode = '23P01', message = 'Appointment status change is unavailable';
      end if;
      update public.appointments set status = requested_status where id = visit.id returning * into visit;
      perform private.record_scheduling_change(
        visit, 'appointment_' || requested_status, null, requested_status <> 'confirmed'
      );
    else
      raise exception using errcode = '22023', message = 'Invalid appointment action';
  end case;
  return visit.id;
end;
$$;

revoke all on function private.scheduling_role(uuid),
  private.scheduling_staff(uuid),
  private.lock_scheduling_provider(uuid, uuid),
  private.scheduling_end_time(uuid, uuid, uuid, timestamptz),
  private.record_scheduling_change(public.appointments, text, public.notification_event_type, boolean, boolean)
from public, anon, authenticated;

revoke all on function public.save_scheduling_service(uuid, text, integer, boolean, uuid),
  public.manage_provider_availability(uuid, uuid, text, uuid, timestamptz, timestamptz),
  public.available_appointment_slots(uuid, uuid, uuid, date, uuid),
  public.book_appointment(uuid, uuid, uuid, timestamptz, uuid),
  public.change_appointment(uuid, uuid, text, timestamptz, public.appointment_status)
from public, anon, authenticated;

grant execute on function public.save_scheduling_service(uuid, text, integer, boolean, uuid),
  public.manage_provider_availability(uuid, uuid, text, uuid, timestamptz, timestamptz),
  public.available_appointment_slots(uuid, uuid, uuid, date, uuid),
  public.book_appointment(uuid, uuid, uuid, timestamptz, uuid),
  public.change_appointment(uuid, uuid, text, timestamptz, public.appointment_status)
to authenticated;

create function public.scheduling_providers(target_clinic uuid)
returns table (id uuid, name text, specialization text, bookable boolean)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  viewer_role public.clinic_role := private.scheduling_role(target_clinic);
begin
  return query
  select provider.id, profile.name, provider.specialization, availability.bookable
  from public.providers provider
  join public.profiles profile on profile.id = provider.user_id
  cross join lateral (
    select exists (
      select 1 from public.availability working_window
      where working_window.clinic_id = provider.clinic_id and working_window.provider_id = provider.id
        and working_window.ends_at > statement_timestamp()
    ) as bookable
  ) availability
  where provider.clinic_id = target_clinic
    and (viewer_role in ('staff', 'admin') or availability.bookable)
  order by profile.name, provider.id;
end;
$$;

revoke all on function public.scheduling_providers(uuid) from public, anon, authenticated;
grant execute on function public.scheduling_providers(uuid) to authenticated;
