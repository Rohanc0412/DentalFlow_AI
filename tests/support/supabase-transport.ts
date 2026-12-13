import { createClient } from '@supabase/supabase-js'
import { vi } from 'vitest'
import type { Database } from '../../types/database.types'

export const fixtureSupabaseUrl = 'http://127.0.0.1:54321'
export const fixtureSupabaseKey = 'test-only-publishable-key'

export type FixtureRoute = (url: URL, init: RequestInit | undefined) => Response

export function fixtureTransport(routes: Record<string, FixtureRoute>) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input))
    const route = routes[url.pathname]
    if (url.origin !== fixtureSupabaseUrl || !route) {
      throw new Error(`Unexpected fixture request to ${url.pathname}`)
    }
    return route(url, init)
  })
}

export function fixtureClient(routes: Record<string, FixtureRoute>) {
  const fetch = fixtureTransport(routes)
  const client = createClient<Database>(fixtureSupabaseUrl, fixtureSupabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch },
  })
  return { client, fetch }
}

export function databaseFailure(code: string) {
  return Response.json({ code, message: 'Internal fixture detail' }, { status: 400 })
}
