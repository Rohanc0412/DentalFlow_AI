import { z } from 'zod'
import { Constants } from '../types/database.types'
import { appointmentStatusSchema, clinicQuerySchema } from './appointment.schema'

const uuid = z.uuid()
const page = z.coerce.number().int().min(1).max(1000).default(1)
const day = z.iso.date().refine((value) => value >= '2000-01-01' && value <= '2100-12-31')
const paginatedClinic = clinicQuerySchema.extend({ page })
export const taskCategories = Constants.public.Enums.task_category
export const taskPriorities = Constants.public.Enums.task_priority
export const taskStatuses = Constants.public.Enums.task_status
const taskCategory = z.enum(taskCategories)
const taskPriority = z.enum(taskPriorities)
const taskStatus = z.enum(taskStatuses)

export const taskListSchema = paginatedClinic.extend({
  status: z.union([taskStatus, z.literal('active')]).optional(),
  priority: taskPriority.optional(),
  category: taskCategory.optional(),
  assignee: z.union([uuid, z.enum(['mine', 'unassigned'])]).optional(),
  due: z.enum(['overdue', 'unset']).optional(),
  dueDay: day.optional(),
  sort: z.enum(['priority', 'due', 'newest']).default('priority'),
  patientId: uuid.optional(),
})
const taskDetails = {
  clinicId: uuid,
  title: z.string().trim().min(1).max(120),
  priority: taskPriority,
  assignedTo: uuid.nullable(),
  dueAt: z.iso.datetime({ offset: true }).nullable(),
  notes: z.string().trim().max(1000),
}
export const createTaskSchema = z.strictObject({ ...taskDetails, patientId: uuid.optional() })
export const updateTaskSchema = z.strictObject({
  ...taskDetails,
  status: taskStatus,
  revision: z.number().int().nonnegative(),
})
export const patientListSchema = paginatedClinic.extend({
  search: z.string().trim().max(80).optional(),
})
export const patientDetailSchema = paginatedClinic.extend({
  panel: z.enum(['upcoming', 'history', 'intake', 'documents', 'tasks']).default('upcoming'),
})
export const dashboardQuerySchema = paginatedClinic
export const notificationFailuresSchema = paginatedClinic.extend({ jobId: uuid.optional() })
export const analyticsSections = [
  'overview',
  'appointments',
  'intake',
  'automation',
  'notifications',
  'tasks',
] as const
export const analyticsSectionSchema = z.enum(analyticsSections)
export const analyticsQuerySchema = clinicQuerySchema
  .extend({
    preset: z.enum(['today', 'week', 'month', 'current-month']).default('today'),
    startDay: day.optional(),
    endDay: day.optional(),
    providerId: uuid.optional(),
    serviceId: uuid.optional(),
    status: appointmentStatusSchema.optional(),
  })
  .refine(({ startDay, endDay }) => {
    if (!startDay || !endDay) return startDay === endDay
    const days = (Date.parse(endDay) - Date.parse(startDay)) / 86_400_000
    return days >= 0 && days <= 92
  })
export const analyticsResultSchema = z.object({
  timezone: z.string(),
  startDay: z.iso.date(),
  endDay: z.iso.date(),
  metrics: z.record(z.string(), z.number().nullable()),
  series: z.record(z.string(), z.record(z.string(), z.number())),
})
export const auditQuerySchema = paginatedClinic.extend({
  action: z.string().trim().max(100).optional(),
})
export const operationsRealtimeSchema = clinicQuerySchema.extend({
  scope: z.literal('operations').optional(),
})

export type TaskListInput = z.infer<typeof taskListSchema>
export type CreateTaskInput = z.infer<typeof createTaskSchema>
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>
export type PatientPanel = z.infer<typeof patientDetailSchema>['panel']
export type AnalyticsSection = z.infer<typeof analyticsSectionSchema>
export type AnalyticsInput = z.infer<typeof analyticsQuerySchema>
export type AnalyticsResult = z.infer<typeof analyticsResultSchema>
