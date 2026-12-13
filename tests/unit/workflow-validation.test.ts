import { describe, expect, it } from 'vitest'
import { assistantChatSchema, citationQuerySchema } from '../../shared/assistant.schema'
import { bookingSchema } from '../../shared/appointment.schema'
import { dashboardPath, invitationSchema, registrationSchema } from '../../shared/auth.schema'
import {
  analyticsQuerySchema,
  analyticsResultSchema,
  createTaskSchema,
  taskListSchema,
  updateTaskSchema,
} from '../../shared/staff-operations.schema'

const clinicId = '10000000-0000-4000-8000-000000000001'
const recordId = '40000000-0000-4000-8000-000000000001'

describe('authentication and workflow inputs', () => {
  it('normalizes public registration and strips authority fields', () => {
    const input = {
      clinicId,
      name: '  Fictional Patient  ',
      email: ' Fictional@EXAMPLE.INVALID ',
      password: 'Fixture-password',
      role: 'admin',
      membership: { clinicId, role: 'admin' },
    }
    expect(registrationSchema.parse(input)).toEqual({
      clinicId,
      name: 'Fictional Patient',
      email: 'fictional@example.invalid',
      password: 'Fixture-password',
    })
    expect(registrationSchema.safeParse({ ...input, password: 'é'.repeat(37) }).success).toBe(false)
    expect(invitationSchema.safeParse({ email: input.email, role: 'owner' }).success).toBe(false)
  })

  it('preserves the selected membership when choosing a portal', () => {
    expect(dashboardPath({ clinicId, clinicName: 'Fictional Harbor', role: 'staff' })).toEqual({
      path: '/staff/dashboard',
      query: { clinic: clinicId },
    })
  })

  it('accepts appointment instants and rejects client durations and ambiguous local times', () => {
    const booking = {
      clinicId,
      providerId: recordId,
      serviceId: recordId,
      startsAt: '2030-06-06T13:00:00Z',
    }
    expect(bookingSchema.safeParse(booking).success).toBe(true)
    expect(bookingSchema.safeParse({ ...booking, durationMinutes: 1 }).success).toBe(false)
    expect(bookingSchema.safeParse({ ...booking, startsAt: '2030-06-06T13:00:00' }).success).toBe(
      false,
    )
  })

  it('bounds assistant input and accepts only a positive citation version', () => {
    const input = { clinicId, message: 'Where is the entrance?' }
    expect(assistantChatSchema.parse(input)).toEqual(input)
    expect(
      assistantChatSchema.safeParse({ ...input, previousQuestion: 'x'.repeat(801) }).success,
    ).toBe(false)
    expect(
      assistantChatSchema.safeParse({ ...input, history: Array(20).fill(input) }).success,
    ).toBe(false)
    expect(citationQuerySchema.parse({ clinicId, version: '2' }).version).toBe(2)
    expect(citationQuerySchema.safeParse({ clinicId, version: '0' }).success).toBe(false)
  })
})

describe('staff input and metrics contracts', () => {
  it('requires a complete analytics range within 93 inclusive clinic days', () => {
    const startDay = '2030-01-01'
    expect(analyticsQuerySchema.parse({ clinicId })).toEqual({ clinicId, preset: 'today' })
    expect(
      analyticsQuerySchema.safeParse({ clinicId, startDay, endDay: '2030-04-03' }).success,
    ).toBe(true)
    expect(
      analyticsQuerySchema.safeParse({ clinicId, startDay, endDay: '2030-04-04' }).success,
    ).toBe(false)
    expect(
      analyticsQuerySchema.safeParse({ clinicId, startDay, endDay: '2029-12-31' }).success,
    ).toBe(false)
    expect(analyticsQuerySchema.safeParse({ clinicId, startDay }).success).toBe(false)
  })

  it('preserves unavailable metrics and real zero counts', () => {
    const response = {
      timezone: 'America/New_York',
      startDay: '2030-06-06',
      endDay: '2030-06-06',
      metrics: { Confirmed: 0, 'Completion rate': null },
      series: {},
    }
    expect(analyticsResultSchema.parse(response)).toEqual(response)
  })

  it('keeps assignment and revision fields bounded', () => {
    const task = {
      clinicId,
      title: '  Fictional review  ',
      priority: 'normal',
      notes: '',
      dueAt: null,
      assignedTo: null,
    }
    expect(createTaskSchema.parse(task).title).toBe('Fictional review')
    expect(createTaskSchema.safeParse({ ...task, status: 'completed' }).success).toBe(false)
    expect(
      updateTaskSchema.safeParse({ ...task, revision: -1, status: 'in_progress' }).success,
    ).toBe(false)
    expect(taskListSchema.safeParse({ clinicId, page: 1001 }).success).toBe(false)
    expect(taskListSchema.parse({ clinicId, assignee: 'mine' }).sort).toBe('priority')
  })
})
