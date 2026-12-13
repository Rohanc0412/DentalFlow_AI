import type { User } from '@supabase/supabase-js'
import type { z } from 'zod'
import { appointmentAcceptsIntake, type IntakeDetail, type IntakeList } from '~/shared/intake'
import {
  intakeDraftSchema,
  intakeFieldErrors,
  intakeSubmissionSchema,
  type intakeListSchema,
  type intakeReviewSchema,
} from '~/shared/intake.schema'
import type { Database, Json } from '~/types/database.types'
import type { clinicClient } from '../utils/auth'
import { clinicTimezone, getAppointment } from './appointment.service'

type ClinicClient = Awaited<ReturnType<typeof clinicClient>>
const INTAKE_FIELDS =
  'id, appointment_id, status, version, revision, submitted_at, reviewed_at, correction_request, form_data'
const INTAKE_PAGE_SIZE = 20
const DB_TIMEOUT_MS = 8_000

function intakeError(error: { code: string }): never {
  switch (error.code) {
    case '22023':
      throw createError({ statusCode: 400, statusMessage: 'Check the intake information.' })
    case '42501':
      throw createError({ statusCode: 403, statusMessage: 'Intake access denied.' })
    case 'P0002':
      throw createError({ statusCode: 404, statusMessage: 'The requested intake is unavailable.' })
    case '23505':
    case '40001':
    case '40P01':
      throw createError({
        statusCode: 409,
        statusMessage: 'The intake or appointment changed. Reopen the latest intake and try again.',
      })
    default:
      throw createError({ statusCode: 503, statusMessage: 'Intake is temporarily unavailable.' })
  }
}

export async function listIntake(
  client: ClinicClient,
  input: z.infer<typeof intakeListSchema>,
): Promise<IntakeList> {
  const offset = (input.page - 1) * INTAKE_PAGE_SIZE
  const query = client
    .from('latest_intake_forms')
    .select('id, status, version, patient_name, starts_at, service_name, submitted_at, form_data')
    .eq('clinic_id', input.clinicId)
    .order('submitted_at', { ascending: false, nullsFirst: false })
    .order('id')
    .range(offset, offset + INTAKE_PAGE_SIZE)
  if (input.status === 'pending_review') query.in('status', ['submitted', 'under_review'])
  else if (input.status) query.eq('status', input.status)
  if (input.search) query.ilike('patient_name', `%${escapeSchedulingSearch(input.search)}%`)
  const [{ data, error }, timezone] = await Promise.all([
    query.abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS)),
    clinicTimezone(client, input.clinicId),
  ])
  if (error) intakeError(error)
  return {
    forms: data.slice(0, INTAKE_PAGE_SIZE).flatMap((row) =>
      row.id && row.status && row.version && row.starts_at && row.patient_name
        ? [
            {
              id: row.id,
              status: row.status,
              version: row.version,
              patientName: row.patient_name,
              serviceName: row.service_name ?? 'Previously booked service',
              startsAt: row.starts_at,
              submittedAt: row.submitted_at,
              invalidFields: Object.keys(
                intakeFieldErrors(intakeSubmissionSchema.safeParse(row.form_data)),
              ).length,
            },
          ]
        : [],
    ),
    timezone,
    hasNextPage: data.length > INTAKE_PAGE_SIZE,
  }
}

async function findIntake(client: ClinicClient, clinicId: string, id: string) {
  const { data, error } = await client
    .from('intake_forms')
    .select(INTAKE_FIELDS)
    .eq('clinic_id', clinicId)
    .eq('id', id)
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
    .maybeSingle()
  if (error) intakeError(error)
  if (!data) intakeError({ code: 'P0002' })
  return data
}

export async function getIntake(
  client: ClinicClient,
  clinicId: string,
  id: string,
  staff: boolean,
): Promise<IntakeDetail> {
  const intake = await findIntake(client, clinicId, id)
  const [{ appointment, timezone }, history, note] = await Promise.all([
    getAppointment(client, clinicId, intake.appointment_id),
    client
      .from('intake_forms')
      .select('id, version, status, submitted_at, correction_request')
      .eq('clinic_id', clinicId)
      .eq('appointment_id', intake.appointment_id)
      .order('version', { ascending: false })
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS)),
    staff
      ? client
          .from('intake_review_notes')
          .select('note')
          .eq('clinic_id', clinicId)
          .eq('intake_form_id', id)
          .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
          .maybeSingle()
      : null,
  ])
  if (history.error) intakeError(history.error)
  if (note?.error) intakeError(note.error)
  return {
    intake,
    appointment,
    timezone,
    history: history.data,
    editable:
      !staff &&
      appointmentAcceptsIntake(appointment) &&
      history.data[0]?.id === intake.id &&
      (intake.status === 'draft' || intake.status === 'changes_requested'),
    staffNote: note?.data?.note ?? null,
  }
}

async function writePatientIntake(
  client: ClinicClient,
  args: Database['public']['Functions']['write_patient_intake']['Args'],
) {
  const { data, error } = await client
    .rpc('write_patient_intake', args)
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
  if (error) intakeError(error)
  return { id: data }
}

export async function createIntake(
  client: ClinicClient,
  user: User,
  input: { clinicId: string; appointmentId: string },
) {
  const { data, error } = await client
    .from('profiles')
    .select('name, phone')
    .eq('id', user.id)
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
    .maybeSingle()
  if (error) intakeError(error)
  const fullName = intakeDraftSchema.shape.fullName.safeParse(data?.name)
  const email = intakeDraftSchema.shape.email.safeParse(user.email)
  const phone = intakeDraftSchema.shape.phone.safeParse(data?.phone)
  return writePatientIntake(client, {
    target_clinic: input.clinicId,
    target_appointment: input.appointmentId,
    intake_action: 'create',
    input_data: {
      ...(fullName.success && fullName.data ? { fullName: fullName.data } : {}),
      ...(email.success && email.data ? { email: email.data } : {}),
      ...(phone.success && phone.data ? { phone: phone.data } : {}),
    },
  })
}

export async function updateIntake(
  client: ClinicClient,
  id: string,
  input: { clinicId: string; revision: number; form?: Json },
) {
  const intake = await findIntake(client, input.clinicId, id)
  if (input.form === undefined && intake.status === 'draft' && intake.revision === input.revision) {
    requireCompleteIntake(intake.form_data)
  }
  const saved = await writePatientIntake(client, {
    target_clinic: input.clinicId,
    target_appointment: intake.appointment_id,
    intake_action: input.form === undefined ? 'submit' : 'save',
    target_intake: id,
    expected_revision: input.revision,
    input_data: input.form,
  })
  return {
    ...saved,
    revision: input.form === undefined ? input.revision : saved.id === id ? input.revision + 1 : 1,
  }
}

function requireCompleteIntake(value: Json) {
  const parsed = intakeSubmissionSchema.safeParse(value)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Complete the required intake fields.',
      data: { fields: intakeFieldErrors(parsed) },
    })
  }
}

export async function reviewIntake(
  client: ClinicClient,
  id: string,
  input: z.infer<typeof intakeReviewSchema>,
) {
  if (input.action === 'approve') {
    const intake = await findIntake(client, input.clinicId, id)
    if (
      intake.revision === input.revision &&
      (intake.status === 'submitted' || intake.status === 'under_review')
    ) {
      requireCompleteIntake(intake.form_data)
    }
  }
  const { data, error } = await client
    .rpc('review_patient_intake', {
      target_clinic: input.clinicId,
      target_intake: id,
      expected_revision: input.revision,
      review_action: input.action,
      patient_correction: input.action === 'request_changes' ? input.correction : undefined,
      private_note: 'staffNote' in input ? input.staffNote : undefined,
    })
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
  if (error) intakeError(error)
  return { id: data }
}
