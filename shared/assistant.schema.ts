import { z } from 'zod'

export const MAX_ASSISTANT_QUESTION = 800
const question = z.string().trim().min(1).max(MAX_ASSISTANT_QUESTION)
export const assistantChatSchema = z.strictObject({
  clinicId: z.uuid(),
  message: question,
  previousQuestion: question.optional(),
})

export const knowledgeClinicSchema = z.object({ clinicId: z.uuid() })
export const citationQuerySchema = knowledgeClinicSchema.extend({
  version: z.coerce.number().int().positive(),
})
export const knowledgeDocumentFields = z.object({
  title: z.string().trim().min(1).max(150),
  category: z.string().trim().min(1).max(60),
  content: z
    .string()
    .trim()
    .min(1)
    .max(12000)
    .refine((text) =>
      Array.from(text).every(
        (char) => char.charCodeAt(0) >= 32 || char === '\n' || char === '\r' || char === '\t',
      ),
    ),
})
export const knowledgeCreateSchema = knowledgeDocumentFields.extend({ clinicId: z.uuid() }).strict()
export const knowledgeEditSchema = knowledgeCreateSchema.extend({
  version: z.number().int().positive(),
})
export const knowledgeActionSchema = z.strictObject({
  clinicId: z.uuid(),
  version: z.number().int().positive(),
  action: z.enum(['ingest', 'publish', 'unpublish', 'archive']),
})

export type AssistantCitation = {
  id: string
  documentId: string
  version: number
  title: string
  heading: string | null
  excerpt: string
}
export type AssistantReply = {
  answer: string
  sources: AssistantCitation[]
  requiresStaffAssistance: boolean
  status: 'answered' | 'insufficient' | 'clinical' | 'urgent'
}
export type PublishedPolicySource = { id: string; title: string; version: number; text: string }
