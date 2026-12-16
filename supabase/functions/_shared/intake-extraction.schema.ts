import { z } from 'zod'

export const EXTRACTION_SCHEMA_VERSION = 'intake-extraction-v1'
export const extractionFieldSchema = z.enum([
  'patientName',
  'dateOfBirth',
  'phone',
  'email',
  'reasonForVisit',
  'allergies',
  'medications',
  'emergencyContact',
])

export const extractionFieldLabels = {
  patientName: 'Patient name',
  dateOfBirth: 'Date of birth',
  phone: 'Phone',
  email: 'Email',
  reasonForVisit: 'Reason for visit',
  allergies: 'Allergies',
  medications: 'Medications',
  emergencyContact: 'Emergency contact',
} satisfies Record<z.infer<typeof extractionFieldSchema>, string>

const text = z.string().trim().min(1).max(400)
const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d ().-]{7,24}$/)
  .transform((value) => (value.startsWith('+') ? '+' : '') + value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\+?\d{7,15}$/))
const birthDate = z.iso
  .date()
  .refine((value) => value >= '1900-01-01' && value <= new Date().toISOString().slice(0, 10))

export const verifiedFieldsSchema = z.strictObject({
  patientName: text.nullable(),
  dateOfBirth: birthDate.nullable(),
  phone: phone.nullable(),
  email: z
    .email()
    .max(254)
    .transform((value) => {
      const boundary = value.lastIndexOf('@')
      return value.slice(0, boundary) + value.slice(boundary).toLowerCase()
    })
    .nullable(),
  reasonForVisit: text.nullable(),
  allergies: z.array(text).min(1).max(20).nullable(),
  medications: z.array(text).min(1).max(20).nullable(),
  emergencyContact: z
    .strictObject({ name: text.nullable(), phone: phone.nullable() })
    .refine((contact) => contact.name !== null || contact.phone !== null)
    .nullable(),
})

const wireText = z.string().nullable()
const evidenceSchema = z.strictObject({
  field: extractionFieldSchema,
  quote: z.string(),
  page: z.number().int().nullable(),
})

// Keep the provider schema within both vendors' structured-output subset.
export const extractionOutputSchema = z.strictObject({
  patientName: wireText,
  dateOfBirth: wireText,
  phone: wireText,
  email: wireText,
  reasonForVisit: wireText,
  allergies: z.array(z.string()).min(1).nullable(),
  medications: z.array(z.string()).min(1).nullable(),
  emergencyContact: z.strictObject({ name: wireText, phone: wireText }).nullable(),
  missingFields: z.array(extractionFieldSchema),
  ambiguousFields: z.array(extractionFieldSchema),
  administrativeSummary: z.string(),
  evidence: z.array(evidenceSchema),
})

export const intakeExtractionSchema = extractionOutputSchema.extend({
  ...verifiedFieldsSchema.shape,
  missingFields: z.array(extractionFieldSchema).max(8),
  ambiguousFields: z.array(extractionFieldSchema).max(8),
  administrativeSummary: text,
  evidence: z
    .array(
      evidenceSchema.extend({
        quote: text,
        page: z.number().int().positive().max(20).nullable(),
      }),
    )
    .max(32),
})

export const reviewExtractionSchema = z
  .strictObject({
    clinicId: z.uuid(),
    revision: z.number().int().min(0).max(20),
    decision: z.enum(['save', 'approve', 'request_changes', 'reject']),
    correction: verifiedFieldsSchema,
    notes: z.string().trim().max(1000),
  })
  .superRefine(({ decision, correction, notes }, context) => {
    if (decision === 'approve' && (!correction.patientName || !correction.reasonForVisit)) {
      context.addIssue({
        code: 'custom',
        path: ['correction'],
        message: 'Confirm the patient name and reason for visit.',
      })
    }
    if ((decision === 'reject' || decision === 'request_changes') && !notes) {
      context.addIssue({
        code: 'custom',
        path: ['notes'],
        message: 'Enter a review note for this decision.',
      })
    }
  })

export type ExtractionField = z.infer<typeof extractionFieldSchema>
export type VerifiedFields = z.output<typeof verifiedFieldsSchema>
export type IntakeExtraction = z.output<typeof intakeExtractionSchema>
