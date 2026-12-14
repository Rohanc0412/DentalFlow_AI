import type { H3Event } from 'h3'
import type { z } from 'zod'
import type { ClinicRole } from '~/shared/auth.schema'
import { intakeIdSchema } from '~/shared/intake.schema'

export function intakeId(event: H3Event) {
  return parseIntakeQuery(getRouterParams(event), intakeIdSchema).id
}

export function parseIntakeQuery<Output>(value: unknown, schema: z.ZodType<Output>) {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Check the intake request.' })
  }
  return parsed.data
}

export async function intakeWrite<Output extends { clinicId: string }>(
  event: H3Event,
  schema: z.ZodType<Output>,
  roles: ClinicRole[],
) {
  checkAuthWriteOrigin(event)
  const input = await readAuthBody(event, schema, 16_384)
  const session = await requireSchedulingRole(event, input.clinicId, roles)
  return { ...session, input }
}
