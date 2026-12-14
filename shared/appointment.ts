import type { AppointmentStatus } from './appointment.schema'
import type { IntakeSummary } from './intake'

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
}

export interface Appointment {
  id: string
  patientId?: string
  providerId: string
  serviceId: string
  patientName: string
  serviceName: string
  providerName: string
  startsAt: string
  endsAt: string
  status: AppointmentStatus
  intake?: IntakeSummary
}

export interface AppointmentSlot {
  startsAt: string
  endsAt: string
}

export interface SchedulingService {
  id: string
  name: string
  durationMinutes: number
  active: boolean
}

export interface SchedulingProvider {
  id: string
  name: string
  specialization: string
  bookable: boolean
}

export interface AvailabilityWindow extends AppointmentSlot {
  id: string
}

export interface AppointmentList {
  appointments: Appointment[]
  timezone: string
  hasNextPage: boolean
}

export function appointmentActions(visit: Appointment, staff: boolean, now = Date.now()) {
  const upcoming = new Date(visit.startsAt).getTime() > now
  const pending = visit.status === 'scheduled' || visit.status === 'confirmed'
  const statuses: AppointmentStatus[] = []
  if (staff) {
    if (visit.status === 'scheduled') statuses.push('confirmed')
    if (visit.status === 'confirmed') statuses.push('checked_in')
    if (visit.status === 'checked_in') statuses.push('completed')
    if (pending && !upcoming) statuses.push('no_show')
  }
  return {
    reschedule: pending && upcoming,
    cancel: pending && (staff || upcoming),
    statuses,
  }
}
