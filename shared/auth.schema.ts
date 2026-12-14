import { z } from 'zod'

export const clinicRoleSchema = z.enum(['patient', 'staff', 'admin'])
export type ClinicRole = z.infer<typeof clinicRoleSchema>

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(254))
const password = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(72)
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use a shorter password.')
const token = z.string().min(16, 'This link is incomplete.').max(256)

export const loginSchema = z.object({ email, password: z.string().min(1).max(72) })
export const registrationSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(100),
  clinicId: z.uuid('Choose a clinic.'),
  email,
  password,
})
export const recoverySchema = z.object({ email })
export const confirmationSchema = z.object({ token })
export const passwordResetSchema = z.object({ token, password })
export const invitationSchema = z.object({ email, role: z.enum(['staff', 'admin']) })
export const acceptInvitationSchema = z.object({ invitationId: z.uuid() })

export interface ClinicMembership {
  clinicId: string
  clinicName: string
  role: ClinicRole
}

export interface ClinicViewer {
  name: string
  email: string
  memberships: ClinicMembership[]
}

export const CLINIC_PORTAL_TITLES: Record<ClinicRole, string> = {
  patient: 'Patient portal',
  staff: 'Staff portal',
  admin: 'Clinic administration',
}

export function dashboardPath(membership: ClinicMembership) {
  return {
    path: `/${membership.role}/dashboard`,
    query: { clinic: membership.clinicId },
  }
}
