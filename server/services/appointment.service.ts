import type { AppointmentQuery, AppointmentStatus, BookingInput } from '~/shared/appointment.schema'
import type { Appointment, AppointmentList, SchedulingProvider } from '~/shared/appointment'
import { clinicDayRange } from '~/shared/clinic-time'
import type { clinicClient } from '../utils/auth'
import { listSchedulingProviders, listSchedulingServices } from './availability.service'

type ClinicClient = Awaited<ReturnType<typeof clinicClient>>
const APPOINTMENT_PAGE_SIZE = 20
const APPOINTMENT_FIELDS =
  'id, patient_id, provider_id, service_id, starts_at, ends_at, status, patients!inner(name)'

interface AppointmentRow {
  id: string
  patient_id: string
  provider_id: string
  service_id: string
  starts_at: string
  ends_at: string
  status: AppointmentStatus
  patients: { name: string }
}

function toAppointment(
  row: AppointmentRow,
  providers: SchedulingProvider[],
  serviceNames: Map<string, string>,
): Appointment {
  return {
    id: row.id,
    patientId: row.patient_id,
    providerId: row.provider_id,
    serviceId: row.service_id,
    patientName: row.patients.name,
    serviceName: serviceNames.get(row.service_id) ?? 'Previously booked service',
    providerName:
      providers.find((provider) => provider.id === row.provider_id)?.name ?? 'Clinic provider',
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    status: row.status,
  }
}

export async function clinicTimezone(client: ClinicClient, clinicId: string) {
  const { data, error } = await client
    .from('clinics')
    .select('timezone')
    .eq('id', clinicId)
    .abortSignal(AbortSignal.timeout(8_000))
    .single()
  if (error) schedulingError(error)
  return data.timezone
}

async function appointmentLabels(client: ClinicClient, clinicId: string) {
  const [providers, services] = await Promise.all([
    listSchedulingProviders(client, clinicId),
    listSchedulingServices(client, clinicId, true),
  ])
  return { providers, serviceNames: new Map(services.map((service) => [service.id, service.name])) }
}

export async function listAppointments(
  client: ClinicClient,
  input: AppointmentQuery,
  includeIntake: boolean,
): Promise<AppointmentList> {
  const timezone = await clinicTimezone(client, input.clinicId)
  const offset = (input.page - 1) * APPOINTMENT_PAGE_SIZE
  const ascending = input.view !== 'history'
  const query = client
    .from('appointments')
    .select(APPOINTMENT_FIELDS)
    .eq('clinic_id', input.clinicId)
    .order('starts_at', { ascending })
    .order('id', { ascending })
    .range(offset, offset + APPOINTMENT_PAGE_SIZE)
  if (input.providerId) query.eq('provider_id', input.providerId)
  if (input.patientId) query.eq('patient_id', input.patientId)
  if (input.appointmentId) query.eq('id', input.appointmentId)
  if (input.status) query.eq('status', input.status)
  if (input.search) query.ilike('patients.name', `%${escapeSchedulingSearch(input.search)}%`)
  if (input.startDate) {
    const range = clinicDayRange(input.startDate, input.days, timezone)
    if (!range) throw createError({ statusCode: 400, statusMessage: 'Choose a valid clinic date.' })
    query.gte('starts_at', range.start).lt('starts_at', range.end)
  }
  const now = new Date().toISOString()
  if (input.upcomingOnly) query.gte('starts_at', now).in('status', ['scheduled', 'confirmed'])
  if (input.view === 'upcoming') {
    query.gte('ends_at', now).in('status', ['scheduled', 'confirmed', 'checked_in'])
  }
  if (input.view === 'history') {
    query.or(`ends_at.lt.${now},status.in.(cancelled,completed,no_show)`)
  }

  const { data, error } = await query.abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  if (!data.length) return { appointments: [], timezone, hasNextPage: false }

  const rows = data.slice(0, APPOINTMENT_PAGE_SIZE)
  const [labels, intakes] = await Promise.all([
    appointmentLabels(client, input.clinicId),
    includeIntake
      ? client
          .from('latest_intake_forms')
          .select('id, appointment_id, status')
          .eq('clinic_id', input.clinicId)
          .in(
            'appointment_id',
            rows.map((row) => row.id),
          )
          .abortSignal(AbortSignal.timeout(8_000))
      : null,
  ])
  if (intakes?.error) schedulingError(intakes.error)
  const byAppointment = new Map(
    intakes?.data.flatMap((form) =>
      form.appointment_id && form.id && form.status
        ? [[form.appointment_id, { id: form.id, status: form.status }] as const]
        : [],
    ),
  )
  return {
    appointments: rows.map((row) => ({
      ...toAppointment(row, labels.providers, labels.serviceNames),
      intake: byAppointment.get(row.id),
    })),
    timezone,
    hasNextPage: data.length > APPOINTMENT_PAGE_SIZE,
  }
}

export async function getAppointment(client: ClinicClient, clinicId: string, id: string) {
  const { data, error } = await client
    .from('appointments')
    .select(APPOINTMENT_FIELDS)
    .eq('clinic_id', clinicId)
    .eq('id', id)
    .abortSignal(AbortSignal.timeout(8_000))
    .maybeSingle()
  if (error) schedulingError(error)
  if (!data)
    throw createError({ statusCode: 404, statusMessage: 'The appointment is unavailable.' })

  const [timezone, { providers, serviceNames }] = await Promise.all([
    clinicTimezone(client, clinicId),
    appointmentLabels(client, clinicId),
  ])
  return { appointment: toAppointment(data, providers, serviceNames), timezone }
}

export async function bookAppointment(client: ClinicClient, input: BookingInput) {
  const { data, error } = await client
    .rpc('book_appointment', {
      target_clinic: input.clinicId,
      target_provider: input.providerId,
      target_service: input.serviceId,
      requested_start: input.startsAt,
      staff_patient: input.patientId,
    })
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return { id: data }
}

type AppointmentChange =
  | { action: 'reschedule'; startsAt: string }
  | { action: 'cancel' }
  | { action: 'status'; status: AppointmentStatus }

export async function changeAppointment(
  client: ClinicClient,
  clinicId: string,
  id: string,
  change: AppointmentChange,
) {
  const { data, error } = await client
    .rpc('change_appointment', {
      target_clinic: clinicId,
      target_appointment: id,
      appointment_action: change.action,
      requested_start: change.action === 'reschedule' ? change.startsAt : undefined,
      requested_status: change.action === 'status' ? change.status : undefined,
    })
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return { id: data }
}

export async function searchSchedulingPatients(
  client: ClinicClient,
  clinicId: string,
  search: string,
) {
  const query = client
    .from('patients')
    .select('id, name')
    .eq('clinic_id', clinicId)
    .order('name')
    .order('id')
    .limit(50)
  if (search) query.ilike('name', `%${escapeSchedulingSearch(search)}%`)
  const { data, error } = await query.abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return data
}
