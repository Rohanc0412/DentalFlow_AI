create type public.intake_status as enum ('draft', 'submitted', 'changes_requested', 'approved');
create type public.document_processing_status as enum (
  'pending', 'processing', 'review_required', 'approved', 'failed'
);
create type public.document_job_status as enum ('pending', 'processing', 'succeeded', 'failed');
create type public.extraction_review_status as enum (
  'review_required', 'changes_requested', 'approved'
);
create type public.task_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.task_status as enum ('open', 'in_progress', 'completed', 'cancelled');
create type public.notification_event_type as enum (
  'booking_confirmation', 'appointment_reminder', 'appointment_rescheduled',
  'appointment_cancelled', 'intake_reminder'
);
create type public.notification_job_status as enum (
  'pending', 'processing', 'accepted', 'delivered', 'failed', 'uncertain', 'cancelled'
);

create table public.intake_forms (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  appointment_id uuid not null,
  patient_id uuid not null,
  form_data jsonb not null default '{}' check (jsonb_typeof(form_data) = 'object'),
  status public.intake_status not null default 'draft',
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  unique (clinic_id, appointment_id, version),
  -- This key prevents assigning a form to a different patient in the same clinic.
  foreign key (clinic_id, appointment_id, patient_id)
    references public.appointments (clinic_id, id, patient_id)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  storage_path text not null unique check (btrim(storage_path) <> ''),
  content_type text not null check (btrim(content_type) <> ''),
  processing_status public.document_processing_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (clinic_id, id),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id)
);

create table public.document_jobs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  document_id uuid not null,
  status public.document_job_status not null default 'pending',
  lease_expires_at timestamptz,
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  next_attempt_at timestamptz not null default now(),
  idempotency_key text not null unique check (btrim(idempotency_key) <> ''),
  created_at timestamptz not null default now(),
  check (max_attempts > 0 and attempts between 0 and max_attempts),
  check ((status = 'processing') = (lease_expires_at is not null)),
  foreign key (clinic_id, document_id) references public.documents (clinic_id, id)
);

create table public.ai_extractions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  document_id uuid not null,
  original_result jsonb not null check (jsonb_typeof(original_result) = 'object'),
  verified_correction jsonb check (jsonb_typeof(verified_correction) = 'object'),
  model text not null check (btrim(model) <> ''),
  prompt_version text not null check (btrim(prompt_version) <> ''),
  review_status public.extraction_review_status not null default 'review_required',
  created_at timestamptz not null default now(),
  unique (clinic_id, document_id),
  foreign key (clinic_id, document_id) references public.documents (clinic_id, id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  assigned_to uuid,
  title text not null check (btrim(title) <> ''),
  priority public.task_priority not null default 'normal',
  status public.task_status not null default 'open',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, assigned_to) references public.clinic_memberships (clinic_id, user_id)
);

create table public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  title text not null check (btrim(title) <> ''),
  content text not null check (btrim(content) <> ''),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  unique (clinic_id, id)
);

create table public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  document_id uuid not null,
  chunk_index integer not null check (chunk_index >= 0),
  text text not null check (btrim(text) <> ''),
  -- Milestone 08 introduces pgvector and selects the embedding dimension.
  embedding real[],
  section_metadata jsonb not null default '{}' check (jsonb_typeof(section_metadata) = 'object'),
  created_at timestamptz not null default now(),
  unique (clinic_id, document_id, chunk_index),
  foreign key (clinic_id, document_id) references public.knowledge_documents (clinic_id, id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  user_id uuid not null,
  message text not null check (btrim(message) <> ''),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, user_id) references public.clinic_memberships (clinic_id, user_id)
);

create table public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  appointment_id uuid not null,
  event_type public.notification_event_type not null,
  scheduled_at timestamptz not null,
  status public.notification_job_status not null default 'pending',
  attempts integer not null default 0,
  idempotency_key text not null unique check (btrim(idempotency_key) <> ''),
  provider_message_id text check (btrim(provider_message_id) <> ''),
  created_at timestamptz not null default now(),
  check (attempts >= 0),
  foreign key (clinic_id, appointment_id) references public.appointments (clinic_id, id)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  actor_id uuid,
  action text not null check (btrim(action) <> ''),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, actor_id) references public.clinic_memberships (clinic_id, user_id)
);

create index intake_forms_clinic_status_created_at_idx
  on public.intake_forms (clinic_id, status, created_at);
create index documents_clinic_patient_idx on public.documents (clinic_id, patient_id);
create unique index document_jobs_one_active_per_document_idx
  on public.document_jobs (clinic_id, document_id) where status in ('pending', 'processing');
create index document_jobs_due_idx
  on public.document_jobs (next_attempt_at, id) where status = 'pending';
create index document_jobs_expired_lease_idx
  on public.document_jobs (lease_expires_at, id) where status = 'processing';
create index tasks_clinic_status_due_at_idx on public.tasks (clinic_id, status, due_at);
create index notifications_clinic_user_created_at_idx
  on public.notifications (clinic_id, user_id, created_at);
create index notification_jobs_due_idx
  on public.notification_jobs (scheduled_at, id) where status = 'pending';
create index notification_jobs_clinic_appointment_idx
  on public.notification_jobs (clinic_id, appointment_id);
create index audit_logs_clinic_created_at_idx on public.audit_logs (clinic_id, created_at);

alter table public.intake_forms enable row level security;
alter table public.documents enable row level security;
alter table public.document_jobs enable row level security;
alter table public.ai_extractions enable row level security;
alter table public.tasks enable row level security;
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.audit_logs enable row level security;

revoke all on table public.intake_forms, public.documents, public.document_jobs,
  public.ai_extractions, public.tasks, public.knowledge_documents, public.knowledge_chunks,
  public.notifications, public.notification_jobs, public.audit_logs
  from public, anon, authenticated;
