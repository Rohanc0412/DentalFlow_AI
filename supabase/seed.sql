-- Local demonstration data only. All names, identities and appointments are fictional.
create temporary table demo_accounts (
  user_id uuid primary key,
  clinic_id uuid,
  role public.clinic_role,
  name text not null,
  email text not null
) on commit drop;

insert into demo_accounts (user_id, clinic_id, role, name, email) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    'patient', 'Demo Patient A', 'patient.a@example.invalid'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
    'staff', 'Demo Provider A', 'staff.a@example.invalid'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
    'admin', 'Demo Admin A', 'admin.a@example.invalid'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002',
    'patient', 'Demo Patient B', 'patient.b@example.invalid'),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002',
    'staff', 'Demo Provider B', 'staff.b@example.invalid'),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002',
    'admin', 'Demo Admin B', 'admin.b@example.invalid'),
  ('20000000-0000-4000-8000-000000000007', null,
    null, 'Demo Unassigned Account', 'unassigned@example.invalid');

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000', user_id, 'authenticated', 'authenticated', email,
  extensions.crypt('LocalDemo!' || user_id::text, extensions.gen_salt('bf')),
  now(), '{"provider":"email","providers":["email"]}', jsonb_build_object('name', name),
  now(), now(), '', '', '', '', '', '', '', ''
from demo_accounts;

insert into auth.identities (
  id, provider_id, user_id, identity_data, provider, created_at, updated_at
)
select
  user_id, user_id::text, user_id,
  jsonb_build_object('sub', user_id::text, 'email', email, 'email_verified', true),
  'email', now(), now()
from demo_accounts;

insert into public.clinics (id, name, timezone) values
  ('10000000-0000-4000-8000-000000000001', 'Fictional Harbor Dental', 'America/New_York'),
  ('10000000-0000-4000-8000-000000000002', 'Fictional Mesa Dental', 'America/Phoenix');

insert into public.profiles (id, name, email)
select user_id, name, email from demo_accounts;

insert into public.clinic_memberships (clinic_id, user_id, role)
select clinic_id, user_id, role from demo_accounts where clinic_id is not null;

insert into public.patients (id, clinic_id, user_id, name) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001', 'Demo Patient A'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
    null, 'Unclaimed Demo Patient A'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000004', 'Demo Patient B'),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002',
    null, 'Unclaimed Demo Patient B');

insert into public.providers (id, clinic_id, user_id, specialization) values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002', 'General dentistry'),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000005', 'General dentistry');

insert into public.services (id, clinic_id, name, duration_minutes) values
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    'Demo exam', 30),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
    'Demo cleaning', 45),
  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002',
    'Demo exam', 30),
  ('50000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002',
    'Demo cleaning', 45);

-- Each window starts at 9 a.m. in its clinic. Fixed UTC dates keep fixture comparisons stable.
insert into public.availability (id, clinic_id, provider_id, starts_at, ends_at) values
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001', '2030-03-12 13:00+00', '2030-03-12 17:00+00'),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000002', '2030-03-12 16:00+00', '2030-03-12 20:00+00');

insert into public.appointments (
  id, clinic_id, patient_id, provider_id, service_id, starts_at, ends_at, status
) values
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001', '2030-03-12 13:00+00',
    '2030-03-12 13:30+00', 'confirmed'),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000002', '2030-03-12 13:30+00',
    '2030-03-12 14:15+00', 'scheduled'),
  ('70000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000003', '2030-03-12 16:00+00',
    '2030-03-12 16:30+00', 'confirmed'),
  ('70000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000004', '2030-03-12 16:30+00',
    '2030-03-12 17:15+00', 'cancelled');

insert into public.tasks (id, clinic_id, assigned_to, title, due_at)
select
  user_id, clinic_id, user_id, 'Review fictional clinic schedule', '2030-03-11 18:00+00'
from demo_accounts
where role = 'staff';
