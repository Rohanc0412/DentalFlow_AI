import { assistantChatSchema } from '~/shared/assistant.schema'
import { askAssistant } from '../../services/assistant.service'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const input = await readAuthBody(event, assistantChatSchema, 12_000)
  return askAssistant(event, input)
})
