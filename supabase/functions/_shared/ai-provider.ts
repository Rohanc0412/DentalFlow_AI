export type ProviderName = 'openai' | 'claude' | 'mock'
export type DocumentInput =
  | { kind: 'text'; text: string }
  | {
      kind: 'visual'
      mime: 'application/pdf' | 'image/jpeg' | 'image/png'
      base64: string
      pages: number
    }

export type Usage = { inputTokens: number; outputTokens: number }
export type ProviderResult = { output: unknown; model: string; usage: Usage | null }
export type ProviderErrorCode =
  'configuration' | 'timeout' | 'transient' | 'provider' | 'invalid_output' | 'input_limit'

export class ProviderError extends Error {
  readonly code: ProviderErrorCode
  readonly usage: Usage | null

  constructor(code: ProviderErrorCode, usage: Usage | null = null) {
    super(code)
    this.code = code
    this.usage = usage
  }
}

export type AnswerFormat = { instructions: string; name: string; schema: object }
export type AnswerSource = {
  citationId: string
  title: string
  heading: string | null
  sentences: readonly string[]
}

export interface AIProvider {
  readonly name: ProviderName
  readonly model: string
  extractIntake(document: DocumentInput, signal: AbortSignal): Promise<ProviderResult>
  summarize(source: string, signal: AbortSignal): Promise<ProviderResult>
  generateAnswer(
    source: readonly AnswerSource[],
    question: string,
    signal: AbortSignal,
    format?: AnswerFormat,
  ): Promise<ProviderResult>
}
