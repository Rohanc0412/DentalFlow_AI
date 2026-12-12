create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Read the authoritative memberships without recursing through their own RLS policies.
create function private.has_clinic_role(
  target_clinic uuid, allowed_roles public.clinic_role[] default null
)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_memberships
    where clinic_id = target_clinic and user_id = (select auth.uid())
      and (allowed_roles is null or role = any(allowed_roles))
  );
$$;

create function private.can_read_profile(target_user uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select target_user = (select auth.uid()) or exists (
    select 1
    from public.clinic_memberships target
    join public.clinic_memberships viewer on viewer.clinic_id = target.clinic_id
    where target.user_id = target_user and viewer.user_id = (select auth.uid())
      and viewer.role in ('staff', 'admin')
  );
$$;

revoke all on function private.has_clinic_role(uuid, public.clinic_role[]) from public, anon;
revoke all on function private.can_read_profile(uuid) from public, anon;
grant execute on function private.has_clinic_role(uuid, public.clinic_role[]) to authenticated;
grant execute on function private.can_read_profile(uuid) to authenticated;

create function public.registration_clinics()
returns table (id uuid, name text)
language sql stable security definer
set search_path = ''
as $$
  select c.id, c.name from public.clinics c order by c.name, c.id;
$$;

revoke all on function public.registration_clinics() from public;
grant execute on function public.registration_clinics() to anon, authenticated;

-- Only the requested clinic and display name enter the bootstrap. Role metadata is ignored.
create function private.bootstrap_patient()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  requested_clinic uuid;
  display_name text;
begin
  if new.raw_user_meta_data ->> 'clinic_id' is null then
    return new;
  end if;

  requested_clinic := (new.raw_user_meta_data ->> 'clinic_id')::uuid;
  display_name := btrim(coalesce(new.raw_user_meta_data ->> 'name', ''));

  if char_length(display_name) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'Invalid display name';
  end if;

  insert into public.profiles (id, name, email)
  values (new.id, display_name, new.email);

  insert into public.clinic_memberships (clinic_id, user_id, role)
  values (requested_clinic, new.id, 'patient');

  insert into public.patients (clinic_id, user_id, name)
  values (requested_clinic, new.id, display_name);

  return new;
end;
$$;

revoke all on function private.bootstrap_patient() from public, anon, authenticated;
create trigger bootstrap_patient
after insert on auth.users
for each row execute function private.bootstrap_patient();

grant select on public.clinics, public.profiles, public.clinic_memberships, public.patients,
  public.providers, public.services, public.availability, public.appointments, public.intake_forms,
  public.documents, public.ai_extractions, public.tasks, public.knowledge_documents,
  public.knowledge_chunks, public.notifications, public.audit_logs to authenticated;

-- Direct client writes stay closed until the owning workflow supplies its transactional contract.
-- No client grant is given to either worker job table.
create policy clinics_read on public.clinics for select to authenticated
using (private.has_clinic_role(id));

create policy profiles_read on public.profiles for select to authenticated
using (private.can_read_profile(id));

create policy memberships_read on public.clinic_memberships for select to authenticated
using (user_id = (select auth.uid()) or private.has_clinic_role(clinic_id, '{admin}'));

create policy patients_read on public.patients for select to authenticated
using (
  (user_id = (select auth.uid()) and private.has_clinic_role(clinic_id))
  or private.has_clinic_role(clinic_id, '{staff,admin}')
);

create policy providers_read on public.providers for select to authenticated
using (private.has_clinic_role(clinic_id));

create policy services_read on public.services for select to authenticated
using (private.has_clinic_role(clinic_id) and (active or private.has_clinic_role(clinic_id, '{staff,admin}')));

create policy availability_read on public.availability for select to authenticated
using (private.has_clinic_role(clinic_id));

-- The patients policy already enforces both ownership and tenant membership.
create policy appointments_read on public.appointments for select to authenticated
using (exists (
  select 1 from public.patients p where p.clinic_id = appointments.clinic_id and p.id = patient_id
));

create policy intake_forms_read on public.intake_forms for select to authenticated
using (exists (
  select 1 from public.patients p where p.clinic_id = intake_forms.clinic_id and p.id = patient_id
));

create policy documents_read on public.documents for select to authenticated
using (exists (
  select 1 from public.patients p where p.clinic_id = documents.clinic_id and p.id = patient_id
));

create policy ai_extractions_read on public.ai_extractions for select to authenticated
using (private.has_clinic_role(clinic_id, '{staff,admin}'));

create policy tasks_read on public.tasks for select to authenticated
using (private.has_clinic_role(clinic_id, '{staff,admin}'));

create policy knowledge_documents_read on public.knowledge_documents for select to authenticated
using (
  (published and private.has_clinic_role(clinic_id))
  or private.has_clinic_role(clinic_id, '{admin}')
);

create policy knowledge_chunks_read on public.knowledge_chunks for select to authenticated
using (exists (
  select 1 from public.knowledge_documents d
  where d.clinic_id = knowledge_chunks.clinic_id and d.id = document_id
));

create policy notifications_read on public.notifications for select to authenticated
using (user_id = (select auth.uid()) and private.has_clinic_role(clinic_id));

create policy audit_logs_read on public.audit_logs for select to authenticated
using (private.has_clinic_role(clinic_id, '{admin}'));

-- Storage is private by default. A patient object is readable only through visible metadata.
-- The later storage milestone creates the buckets and controls all object writes.
create policy patient_document_objects_read on storage.objects for select to authenticated
using (
  bucket_id = 'patient-documents' and exists (
    select 1 from public.documents d where d.storage_path = storage.objects.name
  )
);
