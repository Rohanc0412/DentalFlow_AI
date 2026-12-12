const tokenPages = new Set(['/confirm-email', '/reset-password', '/accept-invitation'])
const protectedPrefixes = ['/patient/', '/staff/', '/admin/', '/api/auth/', '/api/clinics/']

export default defineEventHandler((event) => {
  const { pathname } = getRequestURL(event)
  const path = pathname.replace(/\/$/, '')

  if (tokenPages.has(path)) {
    setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
    setResponseHeader(event, 'Cache-Control', 'no-store')
  } else if (path === '/portal' || protectedPrefixes.some((prefix) => path.startsWith(prefix))) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
  }
})
