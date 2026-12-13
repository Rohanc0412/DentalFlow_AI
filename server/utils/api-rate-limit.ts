import type { SupabaseClient } from '@supabase/supabase-js'
import { createError, setResponseHeader, type H3Event } from 'h3'
import type { Database } from '~/types/database.types'

type RateLimitScope = 'scheduling_write' | 'document_upload' | 'document_retry' | 'analytics'

export async function enforceApiRateLimit(
  event: H3Event,
  client: SupabaseClient<Database>,
  scope: RateLimitScope,
) {
  const { data, error } = await client.rpc('consume_api_rate_limit', { request_scope: scope })
  if (error) {
    throw createError({ statusCode: 503, statusMessage: 'Request limits are unavailable.' })
  }
  if (data > 0) {
    setResponseHeader(event, 'Retry-After', data)
    throw createError({ statusCode: 429, statusMessage: 'Too many requests. Try again shortly.' })
  }
}
