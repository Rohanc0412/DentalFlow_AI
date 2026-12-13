import { z } from 'zod'

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
export const DOCUMENT_FORMATS = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'text/plain': ['txt'],
} as const

export const documentMimeSchema = z.enum([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
])
export const documentClinicSchema = z.strictObject({ clinicId: z.uuid() })
export const documentListSchema = documentClinicSchema.extend({
  page: z.coerce.number().int().min(1).max(1_000).default(1),
  search: z.string().trim().max(80).optional(),
  status: z
    .enum(['pending', 'processing', 'review_required', 'approved', 'failed', 'awaiting_processing'])
    .optional(),
})
export const documentIdSchema = z.strictObject({ id: z.uuid() })
export const documentDownloadSchema = documentClinicSchema.extend({
  disposition: z.enum(['attachment', 'inline']).default('attachment'),
})
export const documentUploadHeaderSchema = z
  .object({
    key: z.uuidv4(),
    filename: z
      .string()
      .max(120)
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9 _().-]*\.[a-zA-Z0-9]+$/)
      .refine((name) => !name.includes('..')),
    mime: documentMimeSchema,
    size: z.number().int().min(1).max(DOCUMENT_MAX_BYTES),
  })
  .refine(({ filename, mime }) => {
    const extension = filename.split('.').at(-1)?.toLowerCase()
    return DOCUMENT_FORMATS[mime].some((allowed) => extension === allowed)
  })

export type DocumentUploadHeader = z.infer<typeof documentUploadHeaderSchema>
