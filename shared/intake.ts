import type { Tables } from '../types/database.types'
import type { ClinicMembership } from './auth.schema'
import type { Appointment } from './appointment'
import type { IntakeStatus } from './intake.schema'

export const INTAKE_STATUS_LABELS: Record<IntakeStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
}

export type IntakeSummary = { id: string; status: IntakeStatus }

export type IntakeRecord = Pick<
  Tables<'intake_forms'>,
  | 'id'
  | 'appointment_id'
  | 'status'
  | 'version'
  | 'revision'
  | 'submitted_at'
  | 'reviewed_at'
  | 'correction_request'
  | 'form_data'
>

export interface IntakeDetail {
  intake: IntakeRecord
  appointment: Appointment
  timezone: string
  editable: boolean
  staffNote: string | null
  history: Pick<IntakeRecord, 'id' | 'version' | 'status' | 'submitted_at' | 'correction_request'>[]
}

export interface IntakeList {
  forms: {
    id: string
    status: IntakeStatus
    version: number
    patientName: string
    startsAt: string
    serviceName: string
    submittedAt: string | null
    invalidFields: number
  }[]
  timezone: string
  hasNextPage: boolean
}

export function appointmentAcceptsIntake(appointment: Pick<Appointment, 'status' | 'endsAt'>) {
  return (
    ['scheduled', 'confirmed', 'checked_in'].includes(appointment.status) &&
    Date.parse(appointment.endsAt) > Date.now()
  )
}

export function intakeRoute(clinic: ClinicMembership, id?: string) {
  const path = '/' + clinic.role + '/intake'
  return { path: id ? path + '/' + id : path, query: { clinic: clinic.clinicId } }
}
