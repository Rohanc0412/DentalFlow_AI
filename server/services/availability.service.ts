import type { AvailabilityChange, ServiceInput, SlotQuery } from '~/shared/appointment.schema'
import type {
  AppointmentSlot,
  AvailabilityWindow,
  SchedulingProvider,
  SchedulingService,
} from '~/shared/appointment'
import type { clinicClient } from '../utils/auth'

type ClinicClient = Awaited<ReturnType<typeof clinicClient>>
const WINDOW_PAGE_SIZE = 30

export async function listSchedulingServices(
  client: ClinicClient,
  clinicId: string,
  includeInactive: boolean,
): Promise<SchedulingService[]> {
  const query = client
    .from('services')
    .select('id, name, duration_minutes, active')
    .eq('clinic_id', clinicId)
    .order('name')
    .order('id')
  if (!includeInactive) query.eq('active', true)
  const { data, error } = await query.abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return data.map((service) => ({
    id: service.id,
    name: service.name,
    durationMinutes: service.duration_minutes,
    active: service.active,
  }))
}

export async function listSchedulingProviders(
  client: ClinicClient,
  clinicId: string,
): Promise<SchedulingProvider[]> {
  const { data, error } = await client
    .rpc('scheduling_providers', { target_clinic: clinicId })
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return data
}

export async function getAvailableSlots(
  client: ClinicClient,
  input: SlotQuery,
): Promise<AppointmentSlot[]> {
  const { data, error } = await client
    .rpc('available_appointment_slots', {
      target_clinic: input.clinicId,
      target_provider: input.providerId,
      target_service: input.serviceId,
      local_day: input.date,
      replacing_appointment: input.appointmentId,
    })
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return data.map((slot) => ({ startsAt: slot.starts_at, endsAt: slot.ends_at }))
}

export async function listProviderAvailability(
  client: ClinicClient,
  clinicId: string,
  providerId: string,
  page: number,
): Promise<{ windows: AvailabilityWindow[]; hasNextPage: boolean }> {
  const offset = (page - 1) * WINDOW_PAGE_SIZE
  const { data, error } = await client
    .from('availability')
    .select('id, starts_at, ends_at')
    .eq('clinic_id', clinicId)
    .eq('provider_id', providerId)
    .gt('ends_at', new Date().toISOString())
    .order('starts_at')
    .order('id')
    .range(offset, offset + WINDOW_PAGE_SIZE)
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return {
    windows: data.slice(0, WINDOW_PAGE_SIZE).map((window) => ({
      id: window.id,
      startsAt: window.starts_at,
      endsAt: window.ends_at,
    })),
    hasNextPage: data.length > WINDOW_PAGE_SIZE,
  }
}

export async function saveSchedulingService(client: ClinicClient, input: ServiceInput) {
  const { data, error } = await client
    .rpc('save_scheduling_service', {
      target_clinic: input.clinicId,
      target_service: input.serviceId,
      service_name: input.name,
      service_minutes: input.durationMinutes,
      service_active: input.active,
    })
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return { id: data }
}

export async function changeProviderAvailability(client: ClinicClient, input: AvailabilityChange) {
  const { data, error } = await client
    .rpc('manage_provider_availability', {
      target_clinic: input.clinicId,
      target_provider: input.providerId,
      window_action: input.action,
      target_window: input.action !== 'create' ? input.windowId : undefined,
      window_start: input.action !== 'delete' ? input.startsAt : undefined,
      window_end: input.action !== 'delete' ? input.endsAt : undefined,
    })
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) schedulingError(error)
  return { id: data }
}
