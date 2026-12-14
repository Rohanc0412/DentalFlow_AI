import { z } from 'zod'

export const notificationClinicSchema = z.strictObject({ clinicId: z.uuid() })
export const notificationIdSchema = z.strictObject({ id: z.uuid() })
