import type { IntakeDraft } from './intake.schema'

type Acknowledgment = 'accurate' | 'fictional'
type TextField = Exclude<keyof IntakeDraft, Acknowledgment>

interface IntakeFieldDefinition {
  key: TextField
  label: string
  type: 'text' | 'email' | 'tel' | 'date' | 'textarea'
  maxLength: number
  optional?: boolean
}

export const INTAKE_STEPS: { title: string; fields: IntakeFieldDefinition[] }[] = [
  {
    title: 'Personal information',
    fields: [
      { key: 'fullName', label: 'Full name', type: 'text', maxLength: 100 },
      { key: 'birthDate', label: 'Date of birth', type: 'date', maxLength: 10 },
      { key: 'email', label: 'Email address', type: 'email', maxLength: 254 },
      { key: 'phone', label: 'Phone number', type: 'tel', maxLength: 26 },
    ],
  },
  {
    title: 'Visit and history',
    fields: [
      { key: 'visitReason', label: 'Reason for visit', type: 'textarea', maxLength: 400 },
      {
        key: 'dentalHistory',
        label: 'Dental visits and procedures',
        type: 'textarea',
        maxLength: 400,
      },
      { key: 'allergies', label: 'Allergies', type: 'textarea', maxLength: 400, optional: true },
      {
        key: 'medications',
        label: 'Current medications',
        type: 'textarea',
        maxLength: 400,
        optional: true,
      },
      {
        key: 'medicalHistory',
        label: 'Medical history',
        type: 'textarea',
        maxLength: 400,
        optional: true,
      },
    ],
  },
  {
    title: 'Emergency contact',
    fields: [
      { key: 'emergencyName', label: 'Contact name', type: 'text', maxLength: 100 },
      { key: 'emergencyRelationship', label: 'Relationship', type: 'text', maxLength: 60 },
      { key: 'emergencyPhone', label: 'Contact phone number', type: 'tel', maxLength: 26 },
    ],
  },
]

export const INTAKE_ACKNOWLEDGMENTS: Record<Acknowledgment, string> = {
  accurate: 'I confirm that the fictional information is accurate for this demonstration.',
  fictional: 'I confirm this form contains only synthetic data and is for demonstration only.',
}
