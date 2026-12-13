import { z } from 'zod'
import { documentStorageClient } from '../server/services/document-storage.service.ts'
import {
  processMockDocument,
  recoverDocumentObjects,
} from '../server/services/document-job.service.ts'

const options = z
  .object({
    outcome: z.enum(['success', 'temporary', 'permanent', 'crash', 'cleanup']).default('success'),
    documentId: z.uuid().optional(),
    leaseSeconds: z.coerce.number().int().min(1).max(300).default(60),
    retrySeconds: z.coerce.number().int().min(1).max(300).default(15),
  })
  .safeParse({
    outcome: process.argv[2],
    documentId: process.argv[3],
    leaseSeconds: process.env.DOCUMENT_LEASE_SECONDS,
    retrySeconds: process.env.DOCUMENT_RETRY_SECONDS,
  })
const url = process.env.NUXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
const secret = process.env.NUXT_DOCUMENT_STORAGE_SECRET

if (!options.success || !url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || !secret) {
  console.error(
    'Set a loopback Supabase API URL and local secret, and check the mock worker arguments.',
  )
  process.exitCode = 1
} else {
  try {
    const client = documentStorageClient(url, secret)
    if (options.data.outcome === 'cleanup') {
      const result = await recoverDocumentObjects(client, options.data.documentId)
      console.log(
        `Document cleanup removed ${result.removed}; ${result.pending} remain for recovery.`,
      )
      if (result.pending) process.exitCode = 1
    } else {
      const result = await processMockDocument(client, {
        ...options.data,
        outcome: options.data.outcome,
      })
      console.log(`Mock document worker: ${result}`)
    }
  } catch {
    console.error('The local document worker could not finish. Check local Supabase and retry.')
    process.exitCode = 1
  }
}
