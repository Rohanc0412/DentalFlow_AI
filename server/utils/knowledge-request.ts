import type { H3Event } from 'h3'
import { z } from 'zod'
import { knowledgeClinicSchema } from '~/shared/assistant.schema'

export function knowledgeParse<T>(value: unknown, schema: z.ZodType<T>) {
  const result = schema.safeParse(value)
  if (!result.success)
    throw createError({
      statusCode: 400,
      statusMessage: 'Check the knowledge or assistant request.',
    })
  return result.data
}

export const knowledgeClinic = (event: H3Event) =>
  knowledgeParse(getQuery(event), knowledgeClinicSchema).clinicId
export const knowledgeId = (event: H3Event) => knowledgeParse(getRouterParam(event, 'id'), z.uuid())
export const requireKnowledgeManager = (event: H3Event, clinicId: string) =>
  requireClinicRole(event, clinicId, ['staff', 'admin'])

export async function knowledgeWrite<T extends { clinicId: string }>(
  event: H3Event,
  schema: z.ZodType<T>,
) {
  checkAuthWriteOrigin(event)
  const input = await readAuthBody(event, schema, 80_000)
  const session = await requireKnowledgeManager(event, input.clinicId)
  return { ...session, input }
}
