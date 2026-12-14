import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda'
import {
  notificationResultSchema,
  uncertainSend,
  type NotificationSender,
} from './notification-email.ts'

export function lambdaNotificationSender(config: {
  region: string
  functionArn: string
  accessKeyId: string
  secretAccessKey: string
  sessionToken?: string
}): NotificationSender {
  const client = new LambdaClient({
    region: config.region,
    maxAttempts: 1,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      sessionToken: config.sessionToken,
    },
  })
  return async (payload) => {
    try {
      const response = await client.send(
        new InvokeCommand({
          FunctionName: config.functionArn,
          InvocationType: 'RequestResponse',
          Payload: new TextEncoder().encode(JSON.stringify(payload)),
        }),
        { abortSignal: AbortSignal.timeout(10_000) },
      )
      if (response.FunctionError || !response.Payload || response.Payload.byteLength > 1_024) {
        return uncertainSend
      }
      const result = notificationResultSchema.safeParse(
        JSON.parse(new TextDecoder().decode(response.Payload)),
      )
      return result.success ? result.data : uncertainSend
    } catch (error) {
      if (error instanceof Error && error.name === 'TooManyRequestsException') {
        return { outcome: 'retry', code: 'invoke_unavailable' }
      }
      if (
        error instanceof Error &&
        [
          'ResourceNotFoundException',
          'AccessDeniedException',
          'InvalidRequestContentException',
        ].includes(error.name)
      ) {
        return { outcome: 'failed', code: 'provider_rejected' }
      }
      return uncertainSend
    }
  }
}
