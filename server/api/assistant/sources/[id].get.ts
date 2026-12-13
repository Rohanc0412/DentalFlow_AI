import { citationQuerySchema } from '~/shared/assistant.schema'
import { readKnowledgeCitation } from '../../../services/knowledge-document.service'

export default defineEventHandler(async (event) => {
  const { clinicId, version } = knowledgeParse(getQuery(event), citationQuerySchema)
  const { client } = await requireClinicRole(event, clinicId)
  return readKnowledgeCitation(client, clinicId, knowledgeId(event), version)
})
