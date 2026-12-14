import type { ClinicMembership } from './auth.schema'

export function staffLocation(
  clinic: ClinicMembership,
  page: string,
  filters: Record<string, string> = {},
) {
  return { path: '/' + clinic.role + '/' + page, query: { clinic: clinic.clinicId, ...filters } }
}

export function staffLabel(value: string) {
  return value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase())
}
