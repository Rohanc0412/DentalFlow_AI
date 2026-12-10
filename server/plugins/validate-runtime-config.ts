import { runtimeConfigSchema } from '../schemas/runtime-config.schema'

export default defineNitroPlugin(() => {
  const result = runtimeConfigSchema.safeParse(useRuntimeConfig())
  if (result.success) return

  const problems = result.error.issues.map((issue) => `${issue.path.join('.')} (${issue.message})`)
  throw new Error(`Invalid DentalFlow AI configuration. ${problems.join(', ')}`)
})
