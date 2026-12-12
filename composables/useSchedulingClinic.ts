import type { ClinicRole } from '~/shared/auth.schema'

export function useSchedulingClinic(role: ClinicRole) {
  const route = useRoute()
  const viewer = useClinicViewer()
  return computed(() =>
    viewer.value?.memberships.find(
      (membership) =>
        membership.role === role &&
        (route.query.clinic === undefined || route.query.clinic === membership.clinicId),
    ),
  )
}
