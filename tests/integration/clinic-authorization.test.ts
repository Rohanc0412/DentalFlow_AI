import { createClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Database } from '../../types/database.types'
import { demoPassword } from '../support/local-demo'

const harbor = '10000000-0000-4000-8000-000000000001'
const mesa = '10000000-0000-4000-8000-000000000002'
const harborPatient = '30000000-0000-4000-8000-000000000001'
const otherHarborPatient = '30000000-0000-4000-8000-000000000002'
const mesaPatient = '30000000-0000-4000-8000-000000000003'

function localClient() {
  const url = process.env.NUXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
  const key = process.env.NUXT_PUBLIC_SUPABASE_KEY ?? process.env.SUPABASE_KEY
  const claims = key?.split('.')[1]
  const anonymous = claims
    ? /"role"\s*:\s*"anon"/.test(Buffer.from(claims, 'base64url').toString('utf8'))
    : false
  if (!url || !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(url) || !key) {
    throw new Error(
      'Configure a local Supabase endpoint and publishable key for integration tests.',
    )
  }
  if (!key.startsWith('sb_publishable_') && !anonymous) {
    throw new Error('Integration tests require an unprivileged Supabase key.')
  }
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

async function signIn(alias: string, id: number) {
  const client = localClient()
  const { error, data } = await client.auth.signInWithPassword({
    email: alias + '@example.invalid',
    password: demoPassword(id),
  })
  expect(error === null && Boolean(data.session)).toBe(true)
  return client
}

describe('PostgREST and Storage with real local identity contexts', () => {
  let patient: ReturnType<typeof localClient>
  let staff: ReturnType<typeof localClient>
  let admin: ReturnType<typeof localClient>
  let unassigned: ReturnType<typeof localClient>

  beforeAll(async () => {
    const [patientClient, staffClient, adminClient, unassignedClient] = await Promise.all([
      signIn('patient.a', 1),
      signIn('staff.a', 2),
      signIn('admin.a', 3),
      signIn('unassigned', 7),
    ])
    patient = patientClient
    staff = staffClient
    admin = adminClient
    unassigned = unassignedClient
  })

  it('returns owned rows to the patient and same-clinic rows to staff', async () => {
    const ids = [harborPatient, otherHarborPatient, mesaPatient]
    const mine = await patient.from('patients').select('id').in('id', ids)
    const clinic = await staff.from('patients').select('id').in('id', ids).order('id')
    expect(mine.error).toBeNull()
    expect(mine.data).toEqual([{ id: harborPatient }])
    expect(clinic.error).toBeNull()
    expect(clinic.data).toEqual([{ id: harborPatient }, { id: otherHarborPatient }])
  })

  it('denies foreign-clinic admin operations and unassigned reads', async () => {
    const [foreign, noMembership] = await Promise.all([
      admin.rpc('get_staff_analytics', { target_clinic: mesa, section: 'overview' }),
      unassigned.from('patients').select('id').limit(1),
    ])
    expect(foreign.error?.code).toBe('42501')
    expect(noMembership.error).toBeNull()
    expect(noMembership.data).toEqual([])
  })

  it('blocks public access, direct membership mutation and privileged jobs', async () => {
    const anon = localClient()
    const [records, promotion, claim] = await Promise.all([
      anon.from('patients').select('id').limit(1),
      patient.from('clinic_memberships').update({ role: 'admin' }).eq('clinic_id', harbor),
      patient.rpc('claim_document_job', {}),
    ])
    expect(records.error?.code).toBe('42501')
    expect(promotion.error?.code).toBe('42501')
    expect(claim.error?.code).toBe('42501')
  })

  it('denies direct Storage writes and signed URLs beyond the patient path', async () => {
    const foreignPath = `${mesa}/${mesaPatient}/30000000-0000-4000-8000-000000000000.txt`
    const bucket = patient.storage.from('patient-documents')
    const [upload, signed] = await Promise.all([
      bucket.upload(foreignPath, new Uint8Array([65]), { contentType: 'text/plain' }),
      bucket.createSignedUrl(foreignPath, 30),
    ])
    expect(upload.error !== null).toBe(true)
    expect(signed.data).toBeNull()
  })
})
