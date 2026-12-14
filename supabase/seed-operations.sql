-- Optional local demonstration fixtures. Apply after the ordinary seeds and before the walkthrough.
-- Fixed IDs make repeated use on the same stack idempotent. Start a fresh local demo for fresh dates.
begin;

with samples (id, clinic_id, patient_id, provider_id, service_id, day_offset, wall_time, status) as (
  values
    ('ba000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000001', 0, '13:00', 'confirmed'),
    ('ba000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000001', -1, '09:00', 'completed'),
    ('ba000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000002', -1, '10:00', 'no_show'),
    ('ba000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000002', -1, '11:00', 'cancelled'),
    ('ba000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002',
      '30000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002',
      '50000000-0000-4000-8000-000000000003', 0, '13:00', 'checked_in')
), localized as (
  select x.id::uuid, c.id clinic_id, x.patient_id::uuid, x.provider_id::uuid, s.id service_id,
    (((now() at time zone c.timezone)::date + x.day_offset) + x.wall_time::time) at time zone c.timezone as starts_at,
    s.duration_minutes, x.status::public.appointment_status
  from samples x join public.clinics c on c.id = x.clinic_id::uuid
  join public.services s on (s.clinic_id, s.id) = (c.id, x.service_id::uuid)
)
insert into public.appointments (id, clinic_id, patient_id, provider_id, service_id, starts_at, ends_at, status)
select id, clinic_id, patient_id, provider_id, service_id, starts_at,
  starts_at + make_interval(mins => duration_minutes), status from localized
on conflict do nothing;

insert into public.availability (id, clinic_id, provider_id, starts_at, ends_at)
select 'ba100000-0000-4000-8000-000000000001', a.clinic_id, a.provider_id, a.starts_at,
  a.starts_at + interval '3 hours'
from public.appointments a where a.id = 'ba000000-0000-4000-8000-000000000002'
on conflict do nothing;

insert into public.intake_forms (clinic_id, appointment_id, patient_id, status, form_data, submitted_at, reviewed_at)
select a.clinic_id, a.id, a.patient_id, 'approved',
  '{"fullName":"Fictional Juniper","birthDate":"1992-05-18","email":"juniper@example.invalid","phone":"202-555-0100","visitReason":"Fictional routine visit","dentalHistory":"Fictional exam","emergencyName":"Fictional Cypress","emergencyRelationship":"Sibling","emergencyPhone":"202-555-0101","accurate":true,"fictional":true}',
  a.starts_at - interval '3 hours', a.starts_at - interval '2 hours'
from public.appointments a where a.id = 'ba000000-0000-4000-8000-000000000002'
on conflict (clinic_id, appointment_id, version) do nothing;

insert into public.tasks (clinic_id, patient_id, title, source_key, priority, due_at, status)
select a.clinic_id, a.patient_id, 'Call fictional patient for an administrative follow-up',
  'fixture:overdue', 'high', a.starts_at, 'open'
from public.appointments a where a.id = 'ba000000-0000-4000-8000-000000000002'
on conflict (clinic_id, source_key) do nothing;

insert into public.tasks (clinic_id, patient_id, title, source_key, status)
select a.clinic_id, a.patient_id, 'Confirm fictional clinic schedule', 'fixture:completed', 'completed'
from public.appointments a where a.id = 'ba000000-0000-4000-8000-000000000002'
on conflict (clinic_id, source_key) do nothing;

insert into public.notification_jobs (clinic_id, appointment_id, event_type, scheduled_at, status,
  attempts, idempotency_key, provider_message_id, processed_at, accepted_at, last_error)
select a.clinic_id, a.id, 'booking_confirmation'::public.notification_event_type, a.starts_at - interval '2 hours',
  'accepted'::public.notification_job_status, 1, 'fixture:mock-acceptance', 'mock-m10-walkthrough', a.starts_at - interval '1 hour',
  a.starts_at - interval '1 hour', null
from public.appointments a where a.id = 'ba000000-0000-4000-8000-000000000002'
union all
select a.clinic_id, a.id, 'booking_confirmation', a.starts_at - interval '2 hours',
  'failed', 1, 'fixture:mock-failure', null, a.starts_at - interval '1 hour', null, 'provider_rejected'
from public.appointments a where a.id = 'ba000000-0000-4000-8000-000000000003'
on conflict (idempotency_key) do nothing;

commit;
