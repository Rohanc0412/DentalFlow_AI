import { knowledgeCreateSchema } from '~/shared/assistant.schema'
import { manageKnowledgeDocument } from '../../../services/knowledge-document.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await knowledgeWrite(event, knowledgeCreateSchema)
  const document = await manageKnowledgeDocument(client, 'create', input)
  setResponseStatus(event, 201)
  return document
})
