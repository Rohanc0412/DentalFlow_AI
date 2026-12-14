import type { z } from 'zod'

export function useAuthForm() {
  const pending = ref(false)
  const error = ref('')

  async function submit<Output>(
    schema: z.ZodType<Output>,
    input: unknown,
    execute: (body: Output) => Promise<unknown>,
  ) {
    if (pending.value) return

    error.value = ''
    const result = schema.safeParse(input)
    if (!result.success) {
      error.value = result.error.issues[0]?.message ?? 'Check the information you entered.'
      return
    }

    pending.value = true
    try {
      await execute(result.data)
    } catch (cause) {
      error.value = parseAuthError(cause)
    } finally {
      pending.value = false
    }
  }

  return { pending, error, submit }
}

function parseAuthError(cause: unknown) {
  if (cause && typeof cause === 'object' && 'data' in cause) {
    const data = cause.data
    if (
      data &&
      typeof data === 'object' &&
      'statusMessage' in data &&
      typeof data.statusMessage === 'string'
    ) {
      return data.statusMessage
    }
  }
  return 'The request could not be completed. Please try again.'
}
