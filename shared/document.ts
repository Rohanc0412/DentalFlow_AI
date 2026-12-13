import type { Database } from '~/types/database.types'

type Tables = Database['public']['Tables']
type Functions = Database['public']['Functions']

export type DocumentStatus = Tables['documents']['Row']['processing_status']
export type DocumentSummary = Pick<
  Tables['documents']['Row'],
  'id' | 'content_type' | 'original_filename' | 'size_bytes' | 'processing_status' | 'created_at'
> & { patientName: string | null }

export type DocumentDetail = DocumentSummary & {
  job: Functions['get_document_job']['Returns'][number] | null
}

export type DocumentList = {
  documents: DocumentSummary[]
  hasNextPage: boolean
  uploadEnabled: boolean
}

export const documentStatusLabels: Record<DocumentStatus, string> = {
  pending: 'Queued',
  processing: 'Processing',
  review_required: 'Ready for review',
  approved: 'Approved',
  failed: 'Processing failed',
}

export function documentStatusLabel(status: DocumentStatus, staff: boolean) {
  if (!staff && status === 'approved') return 'Reviewed'
  if (!staff && status === 'review_required') return 'Awaiting staff review'
  return documentStatusLabels[status]
}
