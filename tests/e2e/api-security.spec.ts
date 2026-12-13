import { expect, test, type APIResponse } from '@playwright/test'
import { appOrigin, demoPassword } from '../support/local-demo'

const headers = { origin: appOrigin }
const harbor = '10000000-0000-4000-8000-000000000001'
const mesa = '10000000-0000-4000-8000-000000000002'
const missing = '30000000-0000-4000-8000-000000000000'

async function assertError(response: APIResponse, status: number) {
  expect(response.status()).toBe(status)
  expect(response.headers()['cache-control']).toContain('no-store')
  const requestId = response.headers()['x-request-id']
  expect(requestId).toMatch(/^[0-9a-f-]{36}$/)
  const body: unknown = await response.json()
  expect(body).toEqual({
    error: true,
    statusCode: status,
    statusMessage: expect.any(String),
    requestId,
  })
}

test('API errors retain status and correlation without echoing requests or internals', async ({
  request,
}) => {
  await assertError(await request.get('/api/auth/me?hint=synthetic-marker'), 401)
  await assertError(
    await request.get('/api/auth/me', { headers: { cookie: 'sb-127-auth-token=invalid' } }),
    401,
  )
  await assertError(
    await request.post('/api/auth/login', {
      headers: { ...headers, 'content-type': 'application/json' },
      data: '{invalid',
    }),
    400,
  )
  await assertError(
    await request.post('/api/auth/login', { headers, data: { email: 'a'.repeat(5000) } }),
    413,
  )
  await assertError(
    await request.post('/api/auth/login', {
      headers: { ...headers, 'content-type': 'application/json-example' },
      data: '{}',
    }),
    415,
  )
  const login = await request.post('/api/auth/login', {
    headers,
    data: { email: 'patient.a@example.invalid', password: demoPassword(1) },
  })
  expect(login.status()).toBe(200)
  expect(await login.json()).toEqual({ ok: true })
  expect(login.headers()['x-request-id']).toBeTruthy()

  await assertError(await request.get(`/api/clinics/${mesa}/patients/${missing}`), 403)
  await assertError(await request.get(`/api/clinics/${harbor}/patients/${missing}`), 404)
  await assertError(
    await request.post('/api/auth/logout', { headers: { origin: 'https://example.invalid' } }),
    403,
  )
  expect((await request.get('/api/auth/me')).status()).toBe(200)
})

test('SSR emits browser protections and an independent script nonce per response', async ({
  request,
}) => {
  const page = await request.get('/login')
  expect(page.status()).toBe(200)
  expect(page.headers()).toMatchObject({
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  })
  expect(page.headers()['strict-transport-security']).toBeUndefined()
  const csp = page.headers()['content-security-policy']
  expect(csp).toContain("frame-ancestors 'none'")
  expect(csp).toContain("object-src 'none'")
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+'/)
  const nonce = csp?.match(/'nonce-([^']+)'/)?.[1]
  expect(nonce).toBeTruthy()
  expect(await page.text()).toContain(`<script nonce="${nonce}"`)
  expect(await page.text()).toMatch(/<form[^>]+method="post"/)
  expect((await request.get('/login')).headers()['content-security-policy']).not.toBe(csp)
  const tokenPage = await request.get('/reset-password')
  expect(tokenPage.headers()['cache-control']).toContain('no-store')
  expect(tokenPage.headers()['referrer-policy']).toBe('no-referrer')
})
