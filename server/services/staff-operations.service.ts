import type { clinicClient } from '~/server/utils/auth'
import { clinicDayRange } from '~/shared/clinic-time'
import { clinicTimezone } from './appointment.service'
import type {
  AnalyticsInput,
  AnalyticsSection,
  CreateTaskInput,
  UpdateTaskInput,
  TaskListInput,
} from '~/shared/staff-operations.schema'
import { analyticsResultSchema } from '~/shared/staff-operations.schema'

export type StaffClient = Awaited<ReturnType<typeof clinicClient>>
export const STAFF_PAGE_SIZE = 20
export const STAFF_TIMEOUT_MS = 8_000

export function staffOperationError(error: { code: string }): never {
  const known: Record<string, [number, string]> = {
    '22023': [400, 'Check the filters, due date, and selected assignee.'],
    '42501': [403, 'Clinic access denied.'],
    P0002: [404, 'The requested record is unavailable.'],
    '40001': [409, 'The task changed or its status must be updated through the linked workflow.'],
  }
  const [statusCode, statusMessage] = known[error.code] ?? [
    503,
    'Staff operations are temporarily unavailable.',
  ]
  throw createError({ statusCode, statusMessage })
}

export function staffPage<T>(data: T[]) {
  return { records: data.slice(0, STAFF_PAGE_SIZE), hasNextPage: data.length > STAFF_PAGE_SIZE }
}

export async function getAnalytics(
  client: StaffClient,
  section: AnalyticsSection,
  input: AnalyticsInput,
) {
  const { data, error } = await client
    .rpc('get_staff_analytics', {
      target_clinic: input.clinicId,
      section,
      start_day: input.startDay,
      end_day: input.endDay,
      date_preset: input.preset,
      target_provider: input.providerId,
      target_service: input.serviceId,
      visit_status: input.status,
    })
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
  if (error) staffOperationError(error)
  const result = analyticsResultSchema.safeParse(data)
  if (!result.success) staffOperationError({ code: 'invalid_result' })
  return result.data
}

const TASK_FIELDS =
  'id, title, category, status, priority, patient_id, appointment_id, intake_form_id, document_id, source_key, assigned_to, due_at, created_at, completed_at, revision, notes, patients(name)'

export async function listTasks(client: StaffClient, input: TaskListInput, viewer: string) {
  const offset = (input.page - 1) * STAFF_PAGE_SIZE
  const query = client.from('tasks').select(TASK_FIELDS).eq('clinic_id', input.clinicId)
  if (input.status === 'active' || input.due === 'overdue')
    query.in('status', ['open', 'in_progress'])
  if (input.status && input.status !== 'active') query.eq('status', input.status)
  if (input.priority) query.eq('priority', input.priority)
  if (input.category) query.eq('category', input.category)
  if (input.patientId) query.eq('patient_id', input.patientId)
  if (input.assignee === 'unassigned') query.is('assigned_to', null)
  else if (input.assignee)
    query.eq('assigned_to', input.assignee === 'mine' ? viewer : input.assignee)
  if (input.due === 'overdue') query.lt('due_at', new Date().toISOString())
  if (input.due === 'unset') query.is('due_at', null)
  if (input.dueDay) {
    const range = clinicDayRange(input.dueDay, 1, await clinicTimezone(client, input.clinicId))
    if (!range) staffOperationError({ code: '22023' })
    query.gte('due_at', range.start).lt('due_at', range.end)
  }
  if (input.sort === 'priority') query.order('priority', { ascending: false })
  if (input.sort !== 'newest') query.order('due_at', { nullsFirst: false })
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + STAFF_PAGE_SIZE)
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
  if (error) staffOperationError(error)
  return staffPage(data)
}

export async function getTask(client: StaffClient, clinicId: string, id: string) {
  const { data, error } = await client
    .from('tasks')
    .select(TASK_FIELDS)
    .eq('clinic_id', clinicId)
    .eq('id', id)
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
    .maybeSingle()
  if (error) staffOperationError(error)
  if (!data) staffOperationError({ code: 'P0002' })
  return data
}

export async function saveTask(
  client: StaffClient,
  input: CreateTaskInput | UpdateTaskInput,
  id?: string,
) {
  const editing = 'revision' in input
  const { data, error } = await client
    .rpc('manage_administrative_task', {
      target_clinic: input.clinicId,
      target_task: id,
      expected_revision: editing ? input.revision : undefined,
      task_title: input.title,
      task_priority: input.priority,
      task_status: editing ? input.status : 'open',
      assignee: input.assignedTo ?? undefined,
      deadline: input.dueAt ?? undefined,
      task_notes: input.notes || undefined,
      target_patient: 'patientId' in input ? input.patientId : undefined,
    })
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
  if (error) staffOperationError(error)
  return { id: data.id, revision: data.revision }
}

export async function listTaskAssignees(client: StaffClient, clinicId: string) {
  const { data, error } = await client
    .rpc('list_task_assignees', { target_clinic: clinicId })
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
  if (error) staffOperationError(error)
  return data
}

export async function listAuditActivity(
  client: StaffClient,
  clinicId: string,
  page: number,
  action?: string,
) {
  const offset = (page - 1) * STAFF_PAGE_SIZE
  const query = client
    .from('audit_logs')
    .select('id, action, actor_id, entity_id, created_at')
    .eq('clinic_id', clinicId)
  if (action) query.eq('action', action)
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + STAFF_PAGE_SIZE)
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
  if (error) staffOperationError(error)
  return staffPage(data)
}
