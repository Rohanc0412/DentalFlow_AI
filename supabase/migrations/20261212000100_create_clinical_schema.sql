create extension if not exists btree_gist with schema extensions;

create type public.clinic_role as enum ('patient', 'staff', 'admin');
create type public.appointment_status as enum (
  'scheduled', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show'
);

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  timezone text not null check (btrim(timezone) <> ''),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id),
  name text not null check (btrim(name) <> ''),
  email text,
  phone text,
  created_at timestamptz not null default now()
);

create table public.clinic_memberships (
  clinic_id uuid not null references public.clinics (id),
  user_id uuid not null references public.profiles (id),
  role public.clinic_role not null,
  created_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);

-- The clinic participates in references to tenant-owned records even where the UUID is global.
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  user_id uuid,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, user_id),
  foreign key (clinic_id, user_id) references public.clinic_memberships (clinic_id, user_id)
);

create table public.providers (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  user_id uuid not null,
  specialization text not null check (btrim(specialization) <> ''),
  created_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, user_id),
  foreign key (clinic_id, user_id) references public.clinic_memberships (clinic_id, user_id)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  name text not null check (btrim(name) <> ''),
  duration_minutes integer not null check (duration_minutes > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, name)
);

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  provider_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (isfinite(starts_at) and isfinite(ends_at) and starts_at < ends_at),
  unique (clinic_id, provider_id, starts_at, ends_at),
  foreign key (clinic_id, provider_id) references public.providers (clinic_id, id)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  provider_id uuid not null,
  service_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  created_at timestamptz not null default now(),
  check (isfinite(starts_at) and isfinite(ends_at) and starts_at < ends_at),
  unique (clinic_id, id),
  unique (clinic_id, id, patient_id),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id),
  foreign key (clinic_id, provider_id) references public.providers (clinic_id, id),
  foreign key (clinic_id, service_id) references public.services (clinic_id, id),
  -- Half-open intervals allow consecutive visits. Only active appointments occupy a slot.
  constraint prevent_overlapping_appointments exclude using gist (
    provider_id extensions.gist_uuid_ops with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('scheduled', 'confirmed', 'checked_in'))
);

create index clinic_memberships_user_clinic_idx on public.clinic_memberships (user_id, clinic_id);
create index appointments_clinic_starts_at_idx on public.appointments (clinic_id, starts_at);
create index appointments_clinic_patient_starts_at_idx
  on public.appointments (clinic_id, patient_id, starts_at);
create index appointments_clinic_provider_starts_at_idx
  on public.appointments (clinic_id, provider_id, starts_at);

alter table public.clinics enable row level security;
alter table public.profiles enable row level security;
alter table public.clinic_memberships enable row level security;
alter table public.patients enable row level security;
alter table public.providers enable row level security;
alter table public.services enable row level security;
alter table public.availability enable row level security;
alter table public.appointments enable row level security;

-- Supabase projects can grant table privileges by default. Milestone 03 adds explicit access.
revoke all on table public.clinics, public.profiles, public.clinic_memberships, public.patients,
  public.providers, public.services, public.availability, public.appointments
  from public, anon, authenticated;
