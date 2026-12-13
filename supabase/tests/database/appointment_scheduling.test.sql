begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into providers (id, clinic_id, user_id, specialization)
values ('40000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'Fictional test provider');
insert into availability (id, clinic_id, provider_id, starts_at, ends_at)
values
  ('60000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '2030-03-15 13:00Z', '2030-03-15 17:00Z'),
  (gen_random_uuid(), '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000009', '2030-03-15 13:00Z', '2030-03-15 17:00Z'),
  (gen_random_uuid(), '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '2020-01-10 14:00Z', '2020-01-10 17:00Z'),
  (gen_random_uuid(), '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '2030-03-10 05:00Z', '2030-03-10 09:00Z'),
  (gen_random_uuid(), '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '2030-11-03 04:00Z', '2030-11-03 08:00Z');
update services set active = false where id = '50000000-0000-4000-8000-000000000002';
insert into appointments (id, clinic_id, patient_id, provider_id, service_id, starts_at, ends_at)
values ('70000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001', '2020-01-10 14:00Z', '2020-01-10 14:30Z');

set local role anon;
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:00Z') $$, '42501', null, 'Anonymous users cannot book');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15')), 15::bigint, 'Four hours yield 15 half-hour slots at 15-minute steps');
select is((select max(ends_at) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15')), '2030-03-15 17:00Z'::timestamptz, 'Last visit ends at the window boundary');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2020-01-10')), 0::bigint, 'Past hours offer no slots');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-10')
  where extract(hour from starts_at at time zone 'America/New_York') = 2), 0::bigint, 'Spring transition skips the nonexistent hour');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-11-03')
  where (starts_at at time zone 'America/New_York')::time = '01:00'), 2::bigint, 'Fall transition offers both UTC instants for the repeated hour');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15') where ends_at - starts_at <> interval '30 minutes'), 0::bigint, 'Slot durations match the active service');
select is((select count(*) from scheduling_providers('10000000-0000-4000-8000-000000000001')), 2::bigint, 'Both eligible Harbor providers are visible');

select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2020-01-10 14:00Z') $$, '22023', null, 'Past appointments cannot be booked');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 13:07Z') $$, '22023', null, 'Off-grid start times are rejected');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 16:45Z') $$, '22023', null, 'An appointment cannot extend beyond working hours');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-16 13:00Z') $$, '22023', null, 'A provider without hours that day cannot be booked');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '2030-03-15 14:00Z') $$, '22023', null, 'An inactive service cannot be booked');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003', '2030-03-15 14:00Z') $$, '22023', null, 'Cross-clinic service cannot be booked');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:00Z') $$, '22023', null, 'Cross-clinic provider cannot be booked');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:00Z') $$, '42501', null, 'Cross-clinic booking is denied');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:00Z', '30000000-0000-4000-8000-000000000002') $$, '42501', null, 'Patient cannot choose a different owner');
select throws_ok($$ update appointments set status = 'completed' $$, '42501', null, 'Authenticated direct writes remain closed');
select throws_ok($$ select manage_provider_availability('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'delete', '60000000-0000-4000-8000-000000000009') $$, '42501', null, 'Patient cannot edit provider hours');
select throws_ok($$ select change_appointment('10000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000002', 'cancel') $$, 'P0002', null, 'Patient cannot cancel another visit');

select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:00Z') as booked_id \gset
select is((select ends_at - starts_at from appointments where id = :'booked_id'), interval '30 minutes', 'Booking uses the service duration');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15') where starts_at in ('2030-03-15 13:45Z', '2030-03-15 14:00Z', '2030-03-15 14:15Z')), 0::bigint, 'Slots that overlap an active booking are excluded');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15') where starts_at = '2030-03-15 14:30Z'), 1::bigint, 'An adjacent slot remains available');
select throws_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:15Z') $$, '23P01', null, 'The original exclusion constraint rejects overlap');
select lives_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:30Z') $$, 'Adjacent bookings succeed');
select lives_ok($$ select book_appointment('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000009', '50000000-0000-4000-8000-000000000001', '2030-03-15 14:00Z') $$, 'Different providers can book overlapping times');
select throws_ok(
  format('select change_appointment(%L, %L, %L, %L)', '10000000-0000-4000-8000-000000000001', :'booked_id', 'reschedule', '2030-03-15 14:30Z'),
  '23P01', null, 'An occupied reschedule fails atomically'
);
select is((select starts_at from appointments where id = :'booked_id'), '2030-03-15 14:00Z'::timestamptz, 'Failed reschedule leaves the original appointment unchanged');
select throws_ok(
  format('select change_appointment(%L, %L, %L, null, %L)', '10000000-0000-4000-8000-000000000001', :'booked_id', 'status', 'checked_in'),
  '42501', null, 'Patient cannot check in an appointment'
);
select throws_ok(
  format('select change_appointment(%L, %L, %L, null, %L)', '10000000-0000-4000-8000-000000000001', :'booked_id', 'status', 'completed'),
  '42501', null, 'Patient cannot complete an appointment'
);
select ok(private.can_receive_appointment_events('appointments:patient:10000000-0000-4000-8000-000000000001:20000000-0000-4000-8000-000000000001'),
  'Patient can join the topic for their own records');
select ok(not private.can_receive_appointment_events('appointments:patient:10000000-0000-4000-8000-000000000001:20000000-0000-4000-8000-000000000007'),
  'Patient cannot join another account topic in their clinic');
select ok(not private.can_receive_appointment_events('appointments:staff:10000000-0000-4000-8000-000000000001'), 'Patient cannot join the clinic staff topic');
set local realtime.topic = 'appointments:patient:10000000-0000-4000-8000-000000000001:20000000-0000-4000-8000-000000000001';
select ok((select count(*) > 0 from realtime.messages), 'Realtime RLS admits the patient topic');
select is((select count(*) from realtime.messages where topic like 'appointments:staff:%'), 0::bigint,
  'A patient topic grants no access to other message rows');

select is(change_appointment('10000000-0000-4000-8000-000000000001', :'booked_id', 'reschedule', '2030-03-15 15:00Z'),
  :'booked_id'::uuid, 'Patient can move an eligible appointment');
select is((select starts_at from appointments where id = :'booked_id'), '2030-03-15 15:00Z'::timestamptz, 'New time is persisted');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15') where starts_at = '2030-03-15 14:00Z'), 1::bigint, 'Rescheduling releases the old slot');

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select ok(private.can_receive_appointment_events('appointments:staff:10000000-0000-4000-8000-000000000001'), 'Harbor staff can join the Harbor staff topic');
select ok(not private.can_receive_appointment_events('appointments:staff:10000000-0000-4000-8000-000000000002'), 'Harbor staff cannot join the Mesa topic');
set local realtime.topic = 'appointments:staff:10000000-0000-4000-8000-000000000002';
select is((select count(*) from realtime.messages), 0::bigint, 'Realtime RLS rejects the Mesa topic for Harbor staff');
set local realtime.topic = 'appointments:staff:10000000-0000-4000-8000-000000000001';
select ok((select count(*) > 0 from realtime.messages), 'Realtime RLS admits the Harbor staff topic');
select throws_ok($$ select manage_provider_availability('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'delete', '60000000-0000-4000-8000-000000000009') $$, '23P01', null, 'An edit cannot invalidate existing appointments');
select throws_ok($$ select manage_provider_availability('10000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'delete', '60000000-0000-4000-8000-000000000009') $$, '42501', null, 'Staff cannot edit across clinics');
select throws_ok($$ select save_scheduling_service('10000000-0000-4000-8000-000000000001', 'Invalid demo', 0, true) $$, '22023', null, 'Service duration must be positive');
select throws_ok($$ select manage_provider_availability('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'create', null, '2030-03-15 15:00Z', '2030-03-15 14:00Z') $$, '22023', null, 'Availability must end after it starts');
select lives_ok(
  $$ select manage_provider_availability('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
     'update', '60000000-0000-4000-8000-000000000009', '2030-03-15 13:00Z', '2030-03-15 18:00Z') $$,
  'Staff can extend a window that contains active appointments'
);
select throws_ok(
  format('select change_appointment(%L, %L, %L, null, %L)', '10000000-0000-4000-8000-000000000001', :'booked_id', 'status', 'no_show'),
  '23P01', null, 'Staff cannot mark a future visit as a no-show'
);
select is(change_appointment('10000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000009', 'status', null, 'no_show'),
  '70000000-0000-4000-8000-000000000009'::uuid, 'Staff can mark an unarrived past appointment as a no-show');
select throws_ok(
  format('select change_appointment(%L, %L, %L, null, %L)', '10000000-0000-4000-8000-000000000001', :'booked_id', 'status', 'completed'),
  '23P01', null, 'Staff cannot bypass the transition sequence'
);
select is(change_appointment('10000000-0000-4000-8000-000000000001', :'booked_id', 'status', null, 'confirmed'), :'booked_id'::uuid, 'Staff can confirm');
select is(change_appointment('10000000-0000-4000-8000-000000000001', :'booked_id', 'cancel'), :'booked_id'::uuid, 'An eligible appointment can be cancelled');
select is(change_appointment('10000000-0000-4000-8000-000000000001', :'booked_id', 'cancel'), :'booked_id'::uuid, 'Cancellation retries are idempotent');
select is((select count(*) from available_appointment_slots('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2030-03-15') where starts_at = '2030-03-15 15:00Z'), 1::bigint, 'Cancellation releases the slot');
select throws_ok(
  format('select change_appointment(%L, %L, %L, null, %L)', '10000000-0000-4000-8000-000000000001', :'booked_id', 'status', 'scheduled'),
  '23P01', null, 'Staff cannot restore cancelled appointments'
);
select is(change_appointment('10000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', 'status', null, 'checked_in'),
  '70000000-0000-4000-8000-000000000001'::uuid, 'Staff can check in a confirmed appointment');
select is(change_appointment('10000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', 'status', null, 'completed'),
  '70000000-0000-4000-8000-000000000001'::uuid, 'Staff can complete a checked-in appointment');
select is(save_scheduling_service('10000000-0000-4000-8000-000000000001', 'Extended demo exam', 45, false, '50000000-0000-4000-8000-000000000001'),
  '50000000-0000-4000-8000-000000000001'::uuid, 'Staff can change and deactivate a service');
select is((select ends_at - starts_at from appointments where id = :'booked_id'),
  interval '30 minutes', 'Catalog edits preserve the duration of existing appointments');

reset role;
select results_eq(
  format('select event_type::text, status::text from notification_jobs where appointment_id = %L order by event_type, status', :'booked_id'),
  $$ values ('appointment_cancelled', 'pending'), ('appointment_reminder', 'cancelled'),
     ('appointment_reminder', 'cancelled'), ('appointment_rescheduled', 'pending'),
     ('booking_confirmation', 'pending'), ('intake_reminder', 'cancelled'), ('intake_reminder', 'cancelled') $$,
  'Only successful booking, move and cancellation produce jobs; both stale reminders are invalidated'
);
select is((select count(*) from notification_jobs where scheduled_at = '2030-03-14 15:00Z'
  and appointment_id = :'booked_id' and event_type = 'appointment_reminder'), 1::bigint,
  'Replacement reminder uses the new start time');
select is((select count(*) from audit_logs where entity_id = :'booked_id'), 4::bigint,
  'Booking, rescheduling, confirmation and cancellation each create one audit event');
select is((select count(*) from appointments where starts_at in ('2030-03-15 13:07Z', '2030-03-15 16:45Z', '2030-03-16 13:00Z')),
  0::bigint, 'Rejected bookings leave no appointments');

select * from finish();
rollback;
