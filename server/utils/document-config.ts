import type { H3Event } from 'h3'
import { documentStorageClient } from '../services/document-storage.service'

export function documentUploadTargetAllowed(apiUrl: string, appHost: string, hasSecret: boolean) {
  const target = URL.parse(apiUrl)
  return (
    hasSecret &&
    target?.protocol === 'http:' &&
    target.hostname === '127.0.0.1' &&
    (appHost === '127.0.0.1' || appHost === 'localhost')
  )
}

export function documentUploadsEnabled(event: H3Event) {
  const config = useRuntimeConfig(event)
  return documentUploadTargetAllowed(
    config.public.supabase.url,
    getRequestURL(event).hostname,
    Boolean(config.documentStorageSecret),
  )
}

export function requireDocumentStorage(event: H3Event) {
  const config = useRuntimeConfig(event)
  if (!config.documentStorageSecret) {
    throw createError({ statusCode: 503, statusMessage: 'Document storage is unavailable.' })
  }
  return documentStorageClient(config.public.supabase.url, config.documentStorageSecret)
}

export function documentLinkLifetime(event: H3Event) {
  const seconds = Number(useRuntimeConfig(event).documentLinkSeconds)
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= 120 ? seconds : 60
}
