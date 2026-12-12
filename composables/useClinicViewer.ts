import type { ClinicViewer } from '~/shared/auth.schema'

export function useClinicViewer() {
  return useState<ClinicViewer | null>('clinic-viewer', () => null)
}
