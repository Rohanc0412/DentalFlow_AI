import { randomUUID } from 'node:crypto'

const tokenPages = new Set(['/confirm-email', '/reset-password', '/accept-invitation'])
const privatePaths = /^\/(?:patient|staff|admin|api|portal)(?:\/|$)/

export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  const path = url.pathname.toLowerCase().replace(/\/$/, '')
  const hasToken = tokenPages.has(path)

  setResponseHeaders(event, {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': hasToken ? 'no-referrer' : 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  })
  if (url.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    setResponseHeader(event, 'Strict-Transport-Security', 'max-age=31536000')
  }
  if (hasToken || privatePaths.test(path)) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
  }
  if (path === '/api' || path.startsWith('/api/')) {
    setResponseHeader(event, 'X-Request-Id', randomUUID())
  }
})
