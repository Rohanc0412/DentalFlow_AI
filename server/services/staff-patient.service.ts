import type { PatientPanel } from '~/shared/staff-operations.schema'
import { clinicTimezone, listAppointments } from './appointment.service'
import {
  listTasks,
  staffOperationError,
  staffPage,
  STAFF_PAGE_SIZE,
  STAFF_TIMEOUT_MS,
  type StaffClient,
} from './staff-operations.service'

export async function listClinicPatients(
  client: StaffClient,
  clinicId: string,
  page: number,
  search?: string,
) {
  const offset = (page - 1) * STAFF_PAGE_SIZE
  const query = client.from('patients').select('id, name').eq('clinic_id', clinicId)
  if (search) query.ilike('name', '%' + escapeSchedulingSearch(search) + '%')
  const { data, error } = await query
    .order('name')
    .order('id')
    .range(offset, offset + STAFF_PAGE_SIZE)
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
  if (error) staffOperationError(error)
  return staffPage(data)
}

export async function getClinicPatient(
  client: StaffClient,
  clinicId: string,
  id: string,
  panel: PatientPanel,
  page: number,
  viewer: string,
) {
  const { data: patient, error } = await client
    .from('patients')
    .select('id, name, created_at')
    .eq('clinic_id', clinicId)
    .eq('id', id)
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
    .maybeSingle()
  if (error) staffOperationError(error)
  if (!patient) staffOperationError({ code: 'P0002' })

  if (panel === 'upcoming' || panel === 'history') {
    const { appointments, ...result } = await listAppointments(
      client,
      {
        clinicId,
        patientId: id,
        page,
        days: 1,
        view: panel,
      },
      true,
    )
    return { patient, panel, ...result, records: appointments }
  }
  const timezone = await clinicTimezone(client, clinicId)
  const offset = (page - 1) * STAFF_PAGE_SIZE
  if (panel === 'intake') {
    const { data, error } = await client
      .from('latest_intake_forms')
      .select('id, status, starts_at, version, service_name')
      .eq('clinic_id', clinicId)
      .eq('patient_id', id)
      .order('starts_at', { ascending: false })
      .order('id')
      .range(offset, offset + STAFF_PAGE_SIZE)
      .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
    if (error) staffOperationError(error)
    return { patient, panel, timezone, ...staffPage(data) }
  }
  if (panel === 'documents') {
    const { data, error } = await client
      .from('documents')
      .select('id, original_filename, processing_status, created_at, ai_extractions(review_status)')
      .eq('clinic_id', clinicId)
      .eq('patient_id', id)
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + STAFF_PAGE_SIZE)
      .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
    if (error) staffOperationError(error)
    return { patient, panel, timezone, ...staffPage(data) }
  }
  return {
    patient,
    panel,
    timezone,
    ...(await listTasks(client, { clinicId, patientId: id, page, sort: 'newest' }, viewer)),
  }
}
