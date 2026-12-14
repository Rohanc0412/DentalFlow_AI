import { knowledgeActionSchema } from '~/shared/assistant.schema'
import {
  ingestKnowledgeDocument,
  manageKnowledgeDocument,
} from '../../../../services/knowledge-document.service'

export default defineEventHandler(async (event) => {
  const { client, user, input } = await knowledgeWrite(event, knowledgeActionSchema)
  const id = knowledgeId(event)
  if (input.action === 'ingest') {
    return ingestKnowledgeDocument(event, input.clinicId, user.id, id, input.version)
  }
  return manageKnowledgeDocument(client, input.action, input, id)
})
