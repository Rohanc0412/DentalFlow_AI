import { createError } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  bookAppointment,
  changeAppointment,
  getAppointment,
  listAppointments,
  searchSchedulingPatients,
} from '../../server/services/appointment.service'
import {
  changeProviderAvailability,
  getAvailableSlots,
  listProviderAvailability,
  listSchedulingServices,
  saveSchedulingService,
} from '../../server/services/availability.service'
import {
  getAnalytics,
  getTask,
  listAuditActivity,
  listTaskAssignees,
  listTasks,
  saveTask,
} from '../../server/services/staff-operations.service'
import { getClinicPatient, listClinicPatients } from '../../server/services/staff-patient.service'
import { escapeSchedulingSearch, schedulingError } from '../../server/utils/scheduling-error'
import { databaseFailure, fixtureClient } from '../support/supabase-transport'

const clinicId = '10000000-0000-4000-8000-000000000001'
const patientId = '30000000-0000-4000-8000-000000000001'
const providerId = '40000000-0000-4000-8000-000000000001'
const serviceId = '50000000-0000-4000-8000-000000000001'
const startsAt = '2030-06-06T13:00:00Z'
const endsAt = '2030-06-06T13:30:00Z'
const row = {
  id: '70000000-0000-4000-8000-000000000001',
  patient_id: patientId,
  provider_id: providerId,
  service_id: serviceId,
  starts_at: startsAt,
  ends_at: endsAt,
  status: 'confirmed',
  patients: { name: 'Synthetic Patient' },
}
const catalog = {
  '/rest/v1/clinics': () => Response.json({ timezone: 'America/New_York' }),
  '/rest/v1/rpc/scheduling_providers': () =>
    Response.json([{ id: providerId, name: 'Demo Dentist' }]),
  '/rest/v1/services': () =>
    Response.json([{ id: serviceId, name: 'Demo Visit', duration_minutes: 30, active: true }]),
}

beforeEach(() => {
  vi.stubGlobal('createError', createError)
  vi.stubGlobal('schedulingError', schedulingError)
  vi.stubGlobal('escapeSchedulingSearch', escapeSchedulingSearch)
})
afterEach(() => vi.unstubAllGlobals())

describe('scheduling service transport', () => {
  it('keeps the clinic day half-open in UTC and joins only intake rows for the requested page', async () => {
    const { client, fetch } = fixtureClient({
      ...catalog,
      '/rest/v1/appointments': (url) => {
        expect(url.searchParams.get('clinic_id')).toBe(`eq.${clinicId}`)
        expect(url.searchParams.getAll('starts_at')).toEqual([
          'gte.2026-03-08T05:00:00.000Z',
          'lt.2026-03-09T04:00:00.000Z',
        ])
        expect(url.searchParams.get('provider_id')).toBe(`eq.${providerId}`)
        expect(url.searchParams.get('patients.name')).toBe('ilike.%Fixture\\%\\_%')
        expect(url.searchParams.get('offset')).toBe('20')
        expect(url.searchParams.get('limit')).toBe('21')
        return Response.json(Array.from({ length: 21 }, (_, i) => ({ ...row, id: String(i) })))
      },
      '/rest/v1/latest_intake_forms': (url) => {
        expect(url.searchParams.get('appointment_id')?.split(',')).toHaveLength(20)
        return Response.json([
          { id: 'draft', appointment_id: '0', status: 'draft' },
          { id: null, appointment_id: '1', status: null },
        ])
      },
    })
    const result = await listAppointments(
      client,
      {
        clinicId,
        providerId,
        search: 'Fixture%_',
        startDate: '2026-03-08',
        days: 1,
        page: 2,
      },
      true,
    )
    expect(result.appointments).toHaveLength(20)
    expect(result.hasNextPage).toBe(true)
    expect(result.appointments[0]).toMatchObject({
      serviceName: 'Demo Visit',
      providerName: 'Demo Dentist',
      intake: { id: 'draft', status: 'draft' },
    })
    expect(result.appointments[1]?.intake).toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(5)
  })

  it('returns an empty history page without requesting labels and maps unavailable appointments to 404', async () => {
    const { client, fetch } = fixtureClient({
      ...catalog,
      '/rest/v1/appointments': () => Response.json([]),
    })
    expect(
      await listAppointments(client, { clinicId, page: 1, days: 1, view: 'history' }, true),
    ).toEqual({ appointments: [], timezone: 'America/New_York', hasNextPage: false })
    expect(fetch).toHaveBeenCalledTimes(2)
    await expect(getAppointment(client, clinicId, row.id)).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('preserves appointment history when a provider or service is missing from the catalog', async () => {
    const { client } = fixtureClient({
      ...catalog,
      '/rest/v1/appointments': () => Response.json([row]),
      '/rest/v1/services': () => Response.json([]),
      '/rest/v1/rpc/scheduling_providers': () => Response.json([]),
    })
    await expect(getAppointment(client, clinicId, row.id)).resolves.toMatchObject({
      appointment: { providerName: 'Clinic provider', serviceName: 'Previously booked service' },
    })
  })

  it('uses server-authoritative booking and transition RPCs and maps an exclusion conflict', async () => {
    const { client } = fixtureClient({
      '/rest/v1/rpc/book_appointment': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          target_clinic: clinicId,
          target_provider: providerId,
          target_service: serviceId,
          requested_start: startsAt,
          staff_patient: patientId,
        })
        return databaseFailure('23P01')
      },
      '/rest/v1/rpc/change_appointment': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          target_clinic: clinicId,
          target_appointment: row.id,
          appointment_action: 'cancel',
        })
        return Response.json(row.id)
      },
    })
    await expect(
      bookAppointment(client, { clinicId, providerId, serviceId, startsAt, patientId }),
    ).rejects.toMatchObject({ statusCode: 409 })
    await expect(
      changeAppointment(client, clinicId, row.id, { action: 'cancel' }),
    ).resolves.toEqual({ id: row.id })
  })

  it('requests only enabled services and derives slot and availability output from the database', async () => {
    const { client } = fixtureClient({
      ...catalog,
      '/rest/v1/services': (url) => {
        expect(url.searchParams.get('active')).toBe('eq.true')
        return catalog['/rest/v1/services']()
      },
      '/rest/v1/rpc/available_appointment_slots': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          local_day: '2030-06-06',
          replacing_appointment: row.id,
        })
        return Response.json([row])
      },
      '/rest/v1/availability': (url) => {
        expect(url.searchParams.get('provider_id')).toBe(`eq.${providerId}`)
        expect(url.searchParams.get('ends_at')).toMatch(/^gt\./)
        return Response.json([row])
      },
      '/rest/v1/patients': (url) => {
        expect(url.searchParams.get('name')).toBe('ilike.%Demo%')
        expect(url.searchParams.get('limit')).toBe('50')
        return Response.json([{ id: patientId }])
      },
    })
    await expect(listSchedulingServices(client, clinicId, false)).resolves.toMatchObject([
      { durationMinutes: 30, active: true },
    ])
    await expect(
      getAvailableSlots(client, {
        clinicId,
        providerId,
        serviceId,
        date: '2030-06-06',
        appointmentId: row.id,
      }),
    ).resolves.toEqual([{ startsAt, endsAt }])
    await expect(listProviderAvailability(client, clinicId, providerId, 1)).resolves.toEqual({
      windows: [{ id: row.id, startsAt, endsAt }],
      hasNextPage: false,
    })
    await expect(searchSchedulingPatients(client, clinicId, 'Demo')).resolves.toEqual([
      { id: patientId },
    ])
  })

  it('omits time fields when deleting an availability window and sends server-side catalog edits', async () => {
    const { client } = fixtureClient({
      '/rest/v1/rpc/manage_provider_availability': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          target_clinic: clinicId,
          target_provider: providerId,
          window_action: 'delete',
          target_window: row.id,
        })
        return Response.json(row.id)
      },
      '/rest/v1/rpc/save_scheduling_service': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          target_service: serviceId,
          service_active: false,
          service_minutes: 30,
        })
        return Response.json(serviceId)
      },
    })
    await expect(
      changeProviderAvailability(client, {
        clinicId,
        providerId,
        action: 'delete',
        windowId: row.id,
      }),
    ).resolves.toEqual({ id: row.id })
    await expect(
      saveSchedulingService(client, {
        clinicId,
        serviceId,
        name: 'Demo',
        durationMinutes: 30,
        active: false,
      }),
    ).resolves.toEqual({ id: serviceId })
  })
})

describe('staff services', () => {
  it('keeps zero metrics and unavailable metrics distinct and rejects a malformed RPC response', async () => {
    const report = {
      timezone: 'America/New_York',
      startDay: '2030-06-06',
      endDay: '2030-06-06',
      metrics: { Visits: 0, Completion: null },
      series: {},
    }
    let invalid = false
    const { client } = fixtureClient({
      '/rest/v1/rpc/get_staff_analytics': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          target_clinic: clinicId,
          section: 'appointments',
        })
        return Response.json(invalid ? { metrics: { Visits: '0' } } : report)
      },
    })
    await expect(
      getAnalytics(client, 'appointments', { clinicId, preset: 'today' }),
    ).resolves.toEqual(report)
    invalid = true
    await expect(
      getAnalytics(client, 'appointments', { clinicId, preset: 'today' }),
    ).rejects.toMatchObject({ statusCode: 503 })
  })

  it('constrains work queues by clinic, owner and clinic-local dates', async () => {
    const { client } = fixtureClient({
      ...catalog,
      '/rest/v1/tasks': (url) => {
        expect(url.searchParams.get('clinic_id')).toBe(`eq.${clinicId}`)
        expect(url.searchParams.get('assigned_to')).toBe(`eq.${providerId}`)
        expect(url.searchParams.get('status')).toBe('in.(open,in_progress)')
        expect(url.searchParams.getAll('due_at')).toEqual([
          'gte.2026-11-01T04:00:00.000Z',
          'lt.2026-11-02T05:00:00.000Z',
        ])
        return Response.json([])
      },
    })
    await expect(
      listTasks(
        client,
        {
          clinicId,
          status: 'active',
          assignee: 'mine',
          dueDay: '2026-11-01',
          category: 'general',
          priority: 'high',
          patientId,
          sort: 'priority',
          page: 1,
        },
        providerId,
      ),
    ).resolves.toEqual({ records: [], hasNextPage: false })
  })

  it('preserves task revision checks and returns only clinic-scoped audit and assignee results', async () => {
    const { client } = fixtureClient({
      '/rest/v1/tasks': () => Response.json([]),
      '/rest/v1/rpc/manage_administrative_task': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          target_clinic: clinicId,
          target_task: row.id,
          expected_revision: 2,
          task_status: 'in_progress',
        })
        return databaseFailure('40001')
      },
      '/rest/v1/rpc/list_task_assignees': () =>
        Response.json([{ id: providerId, name: 'Synthetic Dentist' }]),
      '/rest/v1/audit_logs': (url) => {
        expect(url.searchParams.get('action')).toBe('eq.appointment_booked')
        return Response.json([])
      },
    })
    await expect(getTask(client, clinicId, row.id)).rejects.toMatchObject({ statusCode: 404 })
    await expect(
      saveTask(
        client,
        {
          clinicId,
          title: 'Synthetic follow-up',
          notes: '',
          priority: 'high',
          assignedTo: providerId,
          dueAt: null,
          status: 'in_progress',
          revision: 2,
        },
        row.id,
      ),
    ).rejects.toMatchObject({ statusCode: 409 })
    await expect(listTaskAssignees(client, clinicId)).resolves.toHaveLength(1)
    await expect(listAuditActivity(client, clinicId, 1, 'appointment_booked')).resolves.toEqual({
      records: [],
      hasNextPage: false,
    })
  })

  it.each(['intake', 'documents', 'tasks', 'upcoming', 'history'] as const)(
    'fetches the selected patient %s panel under clinic scope',
    async (panel) => {
      const patient = { id: patientId, name: 'Synthetic Patient' }
      const rows = (url: URL) => {
        expect(url.searchParams.get('clinic_id')).toBe(`eq.${clinicId}`)
        expect(url.searchParams.get('patient_id')).toBe(`eq.${patientId}`)
        return Response.json([])
      }
      const { client } = fixtureClient({
        ...catalog,
        '/rest/v1/patients': (url) => {
          expect(url.searchParams.get('clinic_id')).toBe(`eq.${clinicId}`)
          return Response.json([patient])
        },
        '/rest/v1/latest_intake_forms': rows,
        '/rest/v1/documents': rows,
        '/rest/v1/tasks': rows,
        '/rest/v1/appointments': rows,
      })
      await expect(listClinicPatients(client, clinicId, 1, 'Synthetic')).resolves.toEqual({
        records: [patient],
        hasNextPage: false,
      })
      await expect(
        getClinicPatient(client, clinicId, patientId, panel, 1, providerId),
      ).resolves.toMatchObject({ panel, patient, records: [], hasNextPage: false })
    },
  )
})
