create table public.clinic_invitations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  email text not null check (char_length(email) between 3 and 254 and email = lower(btrim(email))),
  role public.clinic_role not null check (role in ('staff', 'admin')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '3 days'),
  accepted_at timestamptz,
  foreign key (clinic_id, created_by) references public.clinic_memberships (clinic_id, user_id),
  check (expires_at > created_at)
);

alter table public.clinic_invitations enable row level security;
revoke all on table public.clinic_invitations from public, anon, authenticated;
grant select on public.clinic_invitations to authenticated;

create policy invitations_read on public.clinic_invitations for select to authenticated
using (private.has_clinic_role(clinic_id, '{admin}'));

create unique index clinic_invitations_pending_email_idx
  on public.clinic_invitations (clinic_id, email) where accepted_at is null;

create function public.issue_clinic_invitation(
  target_clinic uuid, recipient_email text, invited_role public.clinic_role
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  normalized_email text := lower(btrim(recipient_email));
  invitation_id uuid;
begin
  if actor is null or not private.has_clinic_role(target_clinic, '{admin}') then
    raise exception using errcode = '42501', message = 'Clinic administrator required';
  end if;

  if invited_role is null or invited_role not in ('staff', 'admin')
    or normalized_email is null or char_length(normalized_email) not between 3 and 254
    or normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  then
    raise exception using errcode = '22023', message = 'Invalid invitation';
  end if;

  -- Issuing a replacement rotates the previous link, including an expired pending link.
  insert into public.clinic_invitations (clinic_id, email, role, created_by)
  values (target_clinic, normalized_email, invited_role, actor)
  on conflict (clinic_id, email) where accepted_at is null do update
  set id = excluded.id, role = excluded.role, created_by = excluded.created_by,
      created_at = excluded.created_at, expires_at = excluded.expires_at
  returning id into invitation_id;

  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (target_clinic, actor, 'clinic_invitation_issued', invitation_id);

  return invitation_id;
end;
$$;

create function public.accept_clinic_invitation(invitation_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  invitation public.clinic_invitations%rowtype;
  actor_email text;
  existing_role public.clinic_role;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Verified account required';
  end if;

  select lower(email) into actor_email
  from auth.users where id = actor and email_confirmed_at is not null;

  select * into invitation
  from public.clinic_invitations
  where id = invitation_id and email = actor_email
    and accepted_at is null and expires_at > now()
  for update;

  if not found or not exists (
    select 1 from public.clinic_memberships
    where clinic_id = invitation.clinic_id and user_id = invitation.created_by and role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Invitation unavailable';
  end if;

  insert into public.profiles (id, name, email)
  values (actor, 'Clinic team member', actor_email)
  on conflict (id) do nothing;

  insert into public.clinic_memberships (clinic_id, user_id, role)
  values (invitation.clinic_id, actor, invitation.role)
  on conflict (clinic_id, user_id) do update
  set role = excluded.role
  where clinic_memberships.role = 'patient'
  returning role into existing_role;

  if not found then
    raise exception using errcode = '42501', message = 'Invitation unavailable';
  end if;

  update public.clinic_invitations set accepted_at = now() where id = invitation.id;

  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (invitation.clinic_id, invitation.created_by, 'clinic_membership_granted', actor);

  return invitation.clinic_id;
end;
$$;

revoke all on function public.issue_clinic_invitation(uuid, text, public.clinic_role)
  from public, anon, authenticated;
revoke all on function public.accept_clinic_invitation(uuid) from public, anon, authenticated;
grant execute on function public.issue_clinic_invitation(uuid, text, public.clinic_role) to authenticated;
grant execute on function public.accept_clinic_invitation(uuid) to authenticated;
