const ERROR_RESPONSES: Record<string, { statusCode: number; statusMessage: string }> = {
  '22023': {
    statusCode: 400,
    statusMessage: 'The selected service, provider, or time is unavailable.',
  },
  '42501': { statusCode: 403, statusMessage: 'Scheduling access denied.' },
  P0002: { statusCode: 404, statusMessage: 'The requested scheduling record is unavailable.' },
  '23P01': {
    statusCode: 409,
    statusMessage: 'The requested change conflicts with the current schedule.',
  },
  '23505': { statusCode: 409, statusMessage: 'A matching scheduling record already exists.' },
  '40001': { statusCode: 409, statusMessage: 'The schedule changed. Refresh and try again.' },
  '40P01': { statusCode: 409, statusMessage: 'The schedule changed. Refresh and try again.' },
}

export function schedulingError(error: { code: string }): never {
  throw createError(
    ERROR_RESPONSES[error.code] ?? {
      statusCode: 503,
      statusMessage: 'Scheduling is temporarily unavailable.',
    },
  )
}

export function escapeSchedulingSearch(search: string) {
  return search.replaceAll(/[\\%_]/g, '\\$&')
}
