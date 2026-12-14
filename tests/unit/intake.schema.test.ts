import { describe, expect, it } from 'vitest'
import {
  intakeCreateSchema,
  intakeDraftSchema,
  intakeFieldErrors,
  intakeReviewSchema,
  intakeSaveSchema,
  intakeSubmissionSchema,
} from '../../shared/intake.schema'
import { INTAKE_FIXTURE } from '../support/intake-fixture'

const CLINIC = '10000000-0000-4000-8000-000000000001'

describe('intake validation', () => {
  it('accepts a complete synthetic form and trims field edges', () => {
    expect(
      intakeSubmissionSchema.parse({ ...INTAKE_FIXTURE, fullName: '  Fictional Juniper  ' }),
    ).toEqual(INTAKE_FIXTURE)
  })

  it('accepts incomplete drafts and returns field errors for a final submission', () => {
    const result = intakeDraftSchema.parse({ fullName: INTAKE_FIXTURE.fullName, accurate: false })
    expect(intakeFieldErrors(intakeSubmissionSchema.safeParse(result))).toMatchObject({
      birthDate: expect.any(String),
      email: expect.any(String),
      visitReason: expect.any(String),
      accurate: expect.any(String),
      fictional: expect.any(String),
    })
  })

  it.each([
    ['email', 'missing-at.example.invalid'],
    ['email', 'fictional..address@example.invalid'],
    ['phone', '202-CALL-NOW'],
    ['phone', '123456'],
    ['emergencyPhone', '+1 234 567 890 123 456'],
    ['birthDate', '2024-02-30'],
    ['birthDate', '9999-12-31'],
    ['birthDate', '1899-12-31'],
    ['visitReason', 'x'.repeat(401)],
  ])('rejects invalid %s in a draft and a final submission', (field, value) => {
    const form = { ...INTAKE_FIXTURE, [field]: value }
    expect(intakeDraftSchema.safeParse(form).success).toBe(false)
    expect(intakeFieldErrors(intakeSubmissionSchema.safeParse(form))[field]).toEqual(
      expect.any(String),
    )
  })

  it('requires both acknowledgments at submission', () => {
    const fields = intakeFieldErrors(
      intakeSubmissionSchema.safeParse({
        ...INTAKE_FIXTURE,
        accurate: false,
        fictional: false,
      }),
    )
    expect(Object.keys(fields).sort()).toEqual(['accurate', 'fictional'])
  })

  it('rejects invalid identifiers, unknown fields, protected mutations and missing correction text', () => {
    expect(
      intakeCreateSchema.safeParse({ clinicId: CLINIC, appointmentId: 'invalid' }).success,
    ).toBe(false)
    expect(intakeDraftSchema.safeParse({ reviewNotes: 'Forged value' }).success).toBe(false)
    expect(
      intakeSaveSchema.safeParse({
        clinicId: CLINIC,
        revision: 1,
        form: {},
        status: 'approved',
      }).success,
    ).toBe(false)
    expect(
      intakeReviewSchema.safeParse({
        clinicId: CLINIC,
        revision: 1,
        action: 'request_changes',
        correction: '   ',
      }).success,
    ).toBe(false)
  })
})
