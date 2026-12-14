import { z } from 'zod'
import { Constants } from '../types/database.types'

const uuid = z.uuid()
const date = z.iso.date().refine((value) => value >= '2000-01-01' && value <= '2100-12-31')
const instant = z.iso.datetime({ offset: true })
const clinicId = uuid
const page = z.coerce.number().int().min(1).max(1000).default(1)

export const appointmentStatusSchema = z.enum(Constants.public.Enums.appointment_status)
export const clinicQuerySchema = z.object({ clinicId })
export const appointmentIdSchema = z.object({ id: uuid })
export const slotQuerySchema = z.object({
  clinicId,
  providerId: uuid,
  serviceId: uuid,
  date,
  appointmentId: uuid.optional(),
})
export const appointmentQuerySchema = z.object({
  clinicId,
  patientId: uuid.optional(),
  appointmentId: uuid.optional(),
  upcomingOnly: z.literal('true').optional(),
  providerId: uuid.optional(),
  startDate: date.optional(),
  days: z.coerce
    .number()
    .int()
    .refine((value) => value === 1 || value === 7)
    .default(1),
  status: appointmentStatusSchema.optional(),
  search: z.string().trim().max(80).optional(),
  view: z.enum(['upcoming', 'history']).optional(),
  page,
})
export const bookingSchema = z.strictObject({
  clinicId,
  providerId: uuid,
  serviceId: uuid,
  startsAt: instant,
  patientId: uuid.optional(),
})
export const rescheduleSchema = z.strictObject({ clinicId, startsAt: instant })
export const statusChangeSchema = z.strictObject({ clinicId, status: appointmentStatusSchema })
export const serviceChangeSchema = z.strictObject({
  clinicId,
  serviceId: uuid.optional(),
  name: z.string().trim().min(1).max(100),
  durationMinutes: z.number().int().min(1).max(720),
  active: z.boolean(),
})
const availabilityTarget = { clinicId, providerId: uuid }
const availabilityTimes = { startsAt: instant, endsAt: instant }
export const availabilityChangeSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...availabilityTarget, ...availabilityTimes, action: z.literal('create') }),
  z.strictObject({
    ...availabilityTarget,
    ...availabilityTimes,
    windowId: uuid,
    action: z.literal('update'),
  }),
  z.strictObject({ ...availabilityTarget, windowId: uuid, action: z.literal('delete') }),
])
export const availabilityQuerySchema = z.object({ ...availabilityTarget, page })
export const patientSearchSchema = z.object({
  clinicId,
  search: z.string().trim().max(80).default(''),
})

export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>
export type AppointmentQuery = z.infer<typeof appointmentQuerySchema>
export type SlotQuery = z.infer<typeof slotQuerySchema>
export type BookingInput = z.infer<typeof bookingSchema>
export type ServiceInput = z.infer<typeof serviceChangeSchema>
export type AvailabilityChange = z.infer<typeof availabilityChangeSchema>
