import { createHash } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'
import { readAIConfig } from '../../supabase/functions/_shared/ai-config'
import {
  ProviderError,
  type AIProvider,
  type DocumentInput,
} from '../../supabase/functions/_shared/ai-provider'
import { createHttpProvider } from '../../supabase/functions/_shared/http-ai.provider'
import { mockProvider } from '../../supabase/functions/_shared/mock-ai.provider'
import { extractDocument, estimateCost } from '../../supabase/functions/_shared/extraction.service'
import {
  prepareDocument,
  validateDocumentMetadata,
} from '../../supabase/functions/_shared/document-preparation.service'
import { intakeExtractionSchema } from '../../supabase/functions/_shared/intake-extraction.schema'
import { DOCUMENT_FIXTURES } from '../support/document-fixtures'
import { AMBIGUOUS_INTAKE, COMPLETE_INTAKE } from '../support/extraction-fixtures'

function mockConfig() {
  const defaults = readAIConfig({})
  if (!defaults) throw new Error('Invalid mock defaults')
  return defaults
}
const config = mockConfig()
const document: DocumentInput = { kind: 'text', text: COMPLETE_INTAKE }
const signal = new AbortController().signal

function extract(providers: AIProvider[], input = document as DocumentInput) {
  const reserve = vi.fn(async () => 'reservation')
  const record = vi.fn(async () => {})
  return {
    reserve,
    record,
    result: extractDocument({
      document: input,
      config,
      providers,
      deadline: signal,
      reserve,
      record,
    }),
  }
}

describe('synthetic extraction and validation', () => {
  it('keeps original values, detects missing and conflicting values, ignores instructions', async () => {
    const complete = await extract([mockProvider]).result
    expect(complete).toMatchObject({
      provider: 'mock',
      original: { patientName: 'Avery Example', phone: '+1 (212) 555-0101' },
      flags: { missingFields: [], ambiguousFields: [] },
    })
    const incomplete = await extract([mockProvider], { kind: 'text', text: AMBIGUOUS_INTAKE })
      .result
    expect(incomplete.original).toMatchObject({ email: null, phone: null, medications: null })
    expect(incomplete.flags.ambiguousFields).toEqual(['phone'])
    expect(incomplete.flags.missingFields).toContain('email')
  })

  it.each([
    { dateOfBirth: '2024-02-30' },
    { email: 'bad-email' },
    { phone: '123-456-ABCDE' },
    { medications: [] },
    { administrativeSummary: null },
    { unexpected: 'field' },
    { evidence: [{ field: 'email', quote: 'Invented quote', page: null }] },
    { ambiguousFields: ['patientName'] },
  ])('rejects invalid or ungrounded output %#', async (overrides) => {
    const mock = await mockProvider.extractIntake(document, signal)
    const valid = intakeExtractionSchema.parse(mock.output)
    const provider = {
      ...mockProvider,
      extractIntake: async () => ({ ...mock, output: { ...valid, ...overrides } }),
    }
    await expect(extract([provider]).result).rejects.toMatchObject({ code: 'invalid_output' })
  })

  it('falls back for malformed output without retrying malformed results', async () => {
    const primary = vi.fn(async () => ({ model: 'configured', output: 'invalid', usage: null }))
    const fallback = vi.fn(mockProvider.extractIntake)
    const run = extract([
      { ...mockProvider, name: 'openai', extractIntake: primary },
      { ...mockProvider, name: 'claude', extractIntake: fallback },
    ])
    expect(await run.result).toMatchObject({ fallback: true, provider: 'claude' })
    expect(primary).toHaveBeenCalledTimes(1)
    expect(fallback).toHaveBeenCalledTimes(1)
    expect(run.record.mock.calls).toHaveLength(2)
  })

  it('bounds transient retries and stops after both providers fail', async () => {
    const primary = vi.fn(async () => {
      throw new ProviderError('transient')
    })
    const fallback = vi.fn(async () => {
      throw new ProviderError('timeout')
    })
    const run = extract([
      { ...mockProvider, name: 'openai', extractIntake: primary },
      { ...mockProvider, name: 'claude', extractIntake: fallback },
    ])
    await expect(run.result).rejects.toMatchObject({ code: 'timeout' })
    expect(primary).toHaveBeenCalledTimes(2)
    expect(fallback).toHaveBeenCalledTimes(2)
    expect(run.reserve).toHaveBeenCalledTimes(4)
  })

  it('does not use fallback for a valid incomplete result or call a denied reservation', async () => {
    const fallback = vi.fn(mockProvider.extractIntake)
    await extract([mockProvider, { ...mockProvider, name: 'claude', extractIntake: fallback }], {
      kind: 'text',
      text: AMBIGUOUS_INTAKE,
    }).result
    await expect(
      extractDocument({
        document,
        config,
        providers: [{ ...mockProvider, name: 'claude', extractIntake: fallback }],
        deadline: signal,
        reserve: async () => null,
        record: async () => {},
      }),
    ).rejects.toThrow('budget_limit')
    expect(fallback).not.toHaveBeenCalled()
  })
})

describe('provider request contracts', () => {
  it('requires an explicit provider mode on hosted Edge deployments', () => {
    const hosted = { DENO_DEPLOYMENT_ID: 'synthetic-deployment' }
    expect(readAIConfig(hosted)).toBeNull()
    expect(readAIConfig({ ...hosted, AI_MOCK_MODE: 'true' })?.AI_MOCK_MODE).toBe('true')
    expect(readAIConfig({ ...hosted, AI_MOCK_MODE: 'false' })?.AI_MOCK_MODE).toBe('false')
    expect(readAIConfig({ AI_PROMPT_VERSION: 'intake-admin-v1' })?.AI_PROMPT_VERSION).toBe(
      'intake-admin-v2',
    )
  })

  it('validates settings and surfaces missing credentials without sending a request', async () => {
    expect(
      readAIConfig({
        AI_MOCK_MODE: 'false',
        AI_PRIMARY_PROVIDER: 'claude',
        AI_FALLBACK_PROVIDER: 'claude',
      }),
    ).toBeNull()
    expect(
      readAIConfig({
        AI_MOCK_MODE: 'false',
        AI_PRIMARY_PROVIDER: 'claude',
        AI_FALLBACK_PROVIDER: 'none',
      })?.AI_PRIMARY_PROVIDER,
    ).toBe('claude')
    const request = vi.fn<typeof fetch>()
    await expect(
      createHttpProvider('openai', undefined, config, request).extractIntake(document, signal),
    ).rejects.toMatchObject({ code: 'configuration' })
    expect(request).not.toHaveBeenCalled()
    expect(estimateCost(config, 'openai', { inputTokens: 1000, outputTokens: 100 })).toBe(1200)
    expect(estimateCost(config, 'claude', null)).toBeNull()
  })

  it.each(['openai', 'claude'] as const)(
    'uses structured %s requests with token and output limits',
    async (name) => {
      const mock = await mockProvider.extractIntake(document, signal)
      const body = JSON.stringify(mock.output)
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ input_tokens: 20 }))
        .mockResolvedValueOnce(
          Response.json(
            name === 'openai'
              ? {
                  model: 'observed',
                  status: 'completed',
                  output: [{ type: 'message', content: [{ type: 'output_text', text: body }] }],
                }
              : {
                  model: 'observed',
                  stop_reason: 'end_turn',
                  content: [{ type: 'text', text: body }],
                },
          ),
        )
      const result = await createHttpProvider(
        name,
        'test-placeholder',
        config,
        request,
      ).extractIntake(document, signal)
      expect(result).toEqual({ ...mock, model: 'observed' })
      const count = request.mock.calls[0]
      const generation = request.mock.calls[1]
      const endpoint =
        name === 'openai'
          ? 'https://api.openai.com/v1/responses'
          : 'https://api.anthropic.com/v1/messages'
      expect(generation?.[0]).toBe(endpoint)
      expect(count?.[0]).toBe(endpoint + (name === 'openai' ? '/input_tokens' : '/count_tokens'))
      const payload = JSON.parse(String(generation?.[1]?.body))
      const schema =
        name === 'openai' ? payload.text.format.schema : payload.output_config.format.schema
      expect(schema.properties.evidence.items.properties.page).toEqual({
        type: ['integer', 'null'],
      })
      const nonemptyOrNull = { anyOf: [{ type: 'array', minItems: 1 }, { type: 'null' }] }
      expect(schema.properties.allergies).toMatchObject(nonemptyOrNull)
      expect(schema.properties.medications).toMatchObject(nonemptyOrNull)
      const instructions = name === 'openai' ? payload.instructions : payload.system
      expect(instructions).toContain('preserve that wording as a single list item')
      expect(instructions).toContain('cite each line separately')
      expect(payload).toMatchObject(JSON.parse(String(count?.[1]?.body)))
      if (name === 'openai') {
        expect(payload).toMatchObject({
          store: false,
          max_output_tokens: 1600,
          text: { format: { strict: true, type: 'json_schema' } },
        })
      } else {
        expect(payload).toMatchObject({
          max_tokens: 1600,
          output_config: { format: { type: 'json_schema' } },
        })
      }
      request.mockReset().mockResolvedValueOnce(Response.json({ input_tokens: 12001 }))
      await expect(
        createHttpProvider(name, 'test-placeholder', config, request).extractIntake(
          document,
          signal,
        ),
      ).rejects.toMatchObject({ code: 'input_limit' })
      expect(request).toHaveBeenCalledTimes(1)
    },
  )

  it('normalizes an aborted request as a timeout', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new DOMException('Timed out', 'AbortError'))
    await expect(
      createHttpProvider('claude', 'test-placeholder', config, request).extractIntake(
        document,
        AbortSignal.abort(),
      ),
    ).rejects.toMatchObject({ code: 'timeout' })
  })
})

describe('worker document preparation', () => {
  const id = '10000000-0000-4000-8000-000000000001'
  const base = [id, id, id].join('/')
  const metadata = (mime: string, bytes: Uint8Array, extension: string) => ({
    id,
    clinic_id: id,
    patient_id: id,
    storage_path: base + '.' + extension,
    size_bytes: bytes.length,
    content_sha256: createHash('sha256').update(bytes).digest('hex'),
    content_type: mime,
  })

  it.each(DOCUMENT_FIXTURES)('prepares $name', async ({ buffer, mimeType, name }) => {
    const row = metadata(
      mimeType,
      buffer,
      name === 'sample.jpeg' ? 'jpg' : (name.split('.')[1] ?? ''),
    )
    const input = validateDocumentMetadata(row, row.storage_path, config)
    const blob = new Blob([Uint8Array.from(buffer)], { type: mimeType })
    await expect(prepareDocument(blob, input, config)).resolves.toMatchObject({
      kind: mimeType === 'text/plain' ? 'text' : 'visual',
    })
  })

  it('rejects mismatched ownership, unsupported media, bad signatures and over-limit files', async () => {
    const row = metadata('application/pdf', new TextEncoder().encode('fake'), 'pdf')
    expect(() => validateDocumentMetadata(row, 'different/path.pdf', config)).toThrow(
      'unreadable_document',
    )
    expect(() =>
      validateDocumentMetadata({ ...row, content_type: 'image/svg+xml' }, row.storage_path, config),
    ).toThrow('unsupported_document')
    expect(() =>
      validateDocumentMetadata({ ...row, size_bytes: 3_000_000 }, row.storage_path, config),
    ).toThrow('document_limit')
    const input = validateDocumentMetadata(row, row.storage_path, config)
    await expect(
      prepareDocument(new Blob(['fake'], { type: row.content_type }), input, config),
    ).rejects.toThrow('unreadable_document')
  })

  it('rejects a structurally invalid PDF and a valid PDF above the page limit', async () => {
    const broken = new TextEncoder().encode('%PDF-1.7\n%%EOF')
    const pdf = await PDFDocument.create()
    for (let page = 0; page < 5; page++) pdf.addPage()
    for (const [bytes, expected] of [
      [broken, 'unreadable_document'],
      [await pdf.save(), 'document_limit'],
    ] as const) {
      const row = metadata('application/pdf', bytes, 'pdf')
      const input = validateDocumentMetadata(row, row.storage_path, config)
      await expect(
        prepareDocument(
          new Blob([Uint8Array.from(bytes)], { type: row.content_type }),
          input,
          config,
        ),
      ).rejects.toThrow(expected)
    }
  })
})
