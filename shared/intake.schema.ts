import { z } from 'zod'
import { Constants } from '../types/database.types'

const name = z.string().trim().min(1).max(100)
const history = z.string().trim().min(1).max(400)
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 ()-]{5,23}[0-9]$/)
  .refine((value) => value.replace(/\D/g, '').length >= 7 && value.replace(/\D/g, '').length <= 15)
const birthDate = z.iso
  .date()
  .refine((value) => value >= '1900-01-01' && value <= new Date().toISOString().slice(0, 10))
const email = z.string().trim().max(254).pipe(z.email())

const intakeFields = z.strictObject({
  fullName: name,
  birthDate,
  email,
  phone,
  visitReason: history,
  dentalHistory: history,
  allergies: history.optional(),
  medications: history.optional(),
  medicalHistory: history.optional(),
  emergencyName: name,
  emergencyRelationship: z.string().trim().min(1).max(60),
  emergencyPhone: phone,
  accurate: z.boolean(),
  fictional: z.boolean(),
})

export const intakeDraftSchema = intakeFields.partial()
export const intakeSubmissionSchema = intakeFields.extend({
  accurate: z.literal(true),
  fictional: z.literal(true),
})
export const intakeStatusSchema = z.enum(Constants.public.Enums.intake_status)
export type IntakeDraft = z.infer<typeof intakeDraftSchema>
export type IntakeField = keyof IntakeDraft
export type IntakeStatus = z.infer<typeof intakeStatusSchema>

const clinicId = z.uuid()
const revision = z.number().int().min(1).max(2_147_483_647)
const reviewFields = {
  clinicId,
  revision,
  staffNote: z.string().trim().min(1).max(500).optional(),
}

export const intakeIdSchema = z.strictObject({ id: z.uuid() })
export const intakeClinicSchema = z.strictObject({ clinicId })
export const intakeListSchema = z.strictObject({
  clinicId,
  page: z.coerce.number().int().min(1).max(1000).default(1),
  status: z.union([intakeStatusSchema, z.literal('pending_review')]).optional(),
  search: z.string().trim().max(80).optional(),
})
export const intakeCreateSchema = z.strictObject({ clinicId, appointmentId: z.uuid() })
export const intakeSaveSchema = z.strictObject({ clinicId, revision, form: intakeDraftSchema })
export const intakeSubmitSchema = z.strictObject({ clinicId, revision })
export const intakeReviewSchema = z.discriminatedUnion('action', [
  z.strictObject({ clinicId, revision, action: z.literal('start_review') }),
  z.strictObject({ ...reviewFields, action: z.literal('approve') }),
  z.strictObject({
    ...reviewFields,
    action: z.literal('request_changes'),
    correction: z.string().trim().min(1).max(500),
  }),
])

export function intakeFieldErrors(result: z.ZodSafeParseResult<unknown>) {
  if (result.success) return {}
  const fieldErrors: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = issue.path.at(0)
    if (issue.code === 'unrecognized_keys') {
      fieldErrors.form = 'The form contains unsupported fields.'
    }
    if (typeof key === 'string') {
      const messages: Record<string, string> = {
        birthDate: 'Enter a valid date of birth from 1900 through today.',
        email: 'Enter a valid email address.',
        phone: 'Enter a phone number with 7 to 15 digits.',
        emergencyPhone: 'Enter a phone number with 7 to 15 digits.',
        accurate: 'Confirm this acknowledgment.',
        fictional: 'Confirm this acknowledgment.',
      }
      fieldErrors[key] = messages[key] ?? 'Enter a valid value.'
    }
  }
  return fieldErrors
}
