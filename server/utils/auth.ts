import { createServerClient, parseCookieHeader } from '@supabase/ssr'
import { getRequestHeader, setCookie, setResponseHeaders, type H3Event } from 'h3'
import type { ClinicRole, ClinicViewer } from '~/shared/auth.schema'
import type { Database } from '~/types/database.types'
import { fetchSupabase } from './supabase-request'

const clients = new WeakMap<H3Event, ReturnType<typeof createServerClient<Database>>>()

export function clinicClient(event: H3Event) {
  const existing = clients.get(event)
  if (existing) return existing

  const { url, key, cookiePrefix, cookieOptions } = useRuntimeConfig(event).public.supabase
  const client = createServerClient<Database>(url, key, {
    cookieOptions: { ...cookieOptions, name: cookiePrefix },
    cookies: {
      getAll: () => parseCookieHeader(getRequestHeader(event, 'cookie') ?? ''),
      setAll(cookies, headers) {
        if (event.node.res.headersSent || event.node.res.writableEnded) return
        for (const { name, value, options } of cookies) setCookie(event, name, value, options)
        setResponseHeaders(event, headers)
      },
    },
    global: { fetch: fetchSupabase },
  })
  clients.set(event, client)
  return client
}

export async function requireSession(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const client = await clinicClient(event)
  const { data, error } = await client.auth.getUser()
  if (error || !data.user?.email_confirmed_at) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in to continue.' })
  }
  return { client, user: data.user }
}

export async function requireClinicRole(event: H3Event, clinicId: string, roles?: ClinicRole[]) {
  const session = await requireSession(event)
  const { data, error } = await session.client
    .from('clinic_memberships')
    .select('role')
    .eq('clinic_id', clinicId)
    .eq('user_id', session.user.id)
    .maybeSingle()

  if (error) throw createError({ statusCode: 503, statusMessage: 'Clinic access is unavailable.' })
  if (!data || (roles && !roles.includes(data.role))) {
    throw createError({ statusCode: 403, statusMessage: 'Clinic access denied.' })
  }
  return { ...session, membership: data }
}

export async function getClinicViewer(event: H3Event): Promise<ClinicViewer> {
  const { client, user } = await requireSession(event)
  const [profile, memberships] = await Promise.all([
    client.from('profiles').select('name').eq('id', user.id).maybeSingle(),
    client
      .from('clinic_memberships')
      .select('clinic_id, role, clinics(name)')
      .eq('user_id', user.id)
      .order('clinic_id'),
  ])
  if (profile.error || memberships.error) {
    throw createError({ statusCode: 503, statusMessage: 'Clinic access is unavailable.' })
  }
  return {
    name: profile.data?.name ?? 'DentalFlow member',
    email: user.email ?? '',
    memberships: memberships.data.flatMap((membership) =>
      membership.clinics
        ? [
            {
              clinicId: membership.clinic_id,
              clinicName: membership.clinics.name,
              role: membership.role,
            },
          ]
        : [],
    ),
  }
}
