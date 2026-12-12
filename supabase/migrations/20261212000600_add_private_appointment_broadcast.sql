create function private.can_receive_appointment_events(requested_topic text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.clinic_memberships membership
    join auth.users viewer on viewer.id = membership.user_id and viewer.email_confirmed_at is not null
    where membership.user_id = (select auth.uid()) and (
      (
        membership.role in ('staff', 'admin')
        and requested_topic = 'appointments:staff:' || membership.clinic_id
      ) or (
        requested_topic = 'appointments:patient:' || membership.clinic_id || ':' || membership.user_id
        and exists (
          select 1 from public.patients patient
          where patient.clinic_id = membership.clinic_id and patient.user_id = membership.user_id
        )
      )
    )
  );
$$;

revoke all on function private.can_receive_appointment_events(text) from public, anon, authenticated;
grant execute on function private.can_receive_appointment_events(text) to authenticated;

create policy appointment_broadcast_receive on realtime.messages for select to authenticated
using (
  extension = 'broadcast' and topic = (select realtime.topic())
  and private.can_receive_appointment_events((select realtime.topic()))
);

-- A private Broadcast is a refresh signal only. Appointment data stays behind ordinary RLS reads.
create function private.broadcast_appointment_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  perform realtime.send('{}'::jsonb, 'changed', 'appointments:staff:' || new.clinic_id, true);
  select user_id into owner_id from public.patients
  where clinic_id = new.clinic_id and id = new.patient_id;
  if owner_id is not null then
    perform realtime.send(
      '{}'::jsonb, 'changed', 'appointments:patient:' || new.clinic_id || ':' || owner_id, true
    );
  end if;
  return null;
end;
$$;

revoke all on function private.broadcast_appointment_change() from public, anon, authenticated;
create trigger broadcast_appointment_change
after insert or update on public.appointments
for each row execute function private.broadcast_appointment_change();
