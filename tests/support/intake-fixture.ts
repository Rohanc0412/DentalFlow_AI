import type { IntakeDraft } from '../../shared/intake.schema'

export const INTAKE_FIXTURE = {
  fullName: 'Fictional Juniper',
  birthDate: '1992-05-18',
  email: 'juniper@example.invalid',
  phone: '202-555-0100',
  visitReason: 'Fictional routine visit',
  dentalHistory: 'Fictional exam last year',
  allergies: 'None in this fictional example',
  medications: 'None in this fictional example',
  medicalHistory: 'None in this fictional example',
  emergencyName: 'Fictional Cypress',
  emergencyRelationship: 'Sibling',
  emergencyPhone: '+1 (202) 555-0101',
  accurate: true,
  fictional: true,
} satisfies IntakeDraft
