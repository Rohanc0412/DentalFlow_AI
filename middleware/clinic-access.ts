import { clinicRoleSchema, dashboardPath, type ClinicViewer } from '~/shared/auth.schema'

export default defineNuxtRouteMiddleware(async (to) => {
  const viewer = useClinicViewer()
  const event = useRequestEvent()
  const response = await $fetch.raw<ClinicViewer>('/api/auth/me', {
    headers: useRequestHeaders(['cookie']),
    ignoreResponseError: true,
  })

  // An internal SSR request may rotate an expired token. Forward its replacement cookie.
  if (import.meta.server && event) {
    const { appendResponseHeader } = await import('h3')
    for (const cookie of response.headers.getSetCookie()) {
      appendResponseHeader(event, 'set-cookie', cookie)
    }
  }

  if (response.status === 401) {
    viewer.value = null
    return navigateTo('/login')
  }
  if (!response.ok || !response._data) {
    throw createError({ statusCode: 503, statusMessage: 'Clinic access is unavailable.' })
  }

  viewer.value = response._data
  if (to.path === '/portal') {
    const membership = response._data.memberships[0]
    return navigateTo(membership ? dashboardPath(membership) : '/no-access')
  }

  const role = clinicRoleSchema.safeParse(to.meta.clinicRole)
  const permitted =
    role.success &&
    response._data.memberships.some(
      (membership) =>
        membership.role === role.data &&
        (to.query.clinic === undefined || to.query.clinic === membership.clinicId),
    )
  if (!permitted) return navigateTo('/no-access')
})
