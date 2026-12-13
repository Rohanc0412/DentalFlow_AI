import { knowledgeEditSchema } from '~/shared/assistant.schema'
import { manageKnowledgeDocument } from '../../../services/knowledge-document.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await knowledgeWrite(event, knowledgeEditSchema)
  return manageKnowledgeDocument(client, 'edit', input, knowledgeId(event))
})
