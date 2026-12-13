import { knowledgeDocument } from '../../../services/knowledge-document.service'

export default defineEventHandler(async (event) => {
  const clinicId = knowledgeClinic(event)
  const { client } = await requireKnowledgeManager(event, clinicId)
  return knowledgeDocument(client, clinicId, knowledgeId(event))
})
