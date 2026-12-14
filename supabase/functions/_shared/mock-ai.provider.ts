import type { AIProvider, DocumentInput } from './ai-provider.ts'
import {
  extractionFieldLabels,
  extractionFieldSchema,
  type ExtractionField,
} from './intake-extraction.schema.ts'

export const mockProvider: AIProvider = {
  name: 'mock',
  model: 'deterministic-fixture-v1',
  // Preserve rejected promises for the same failure paths as the live adapter.
  // deno-lint-ignore require-await
  async extractIntake(document: DocumentInput) {
    const lines = document.kind === 'text' ? document.text.split(/\r?\n/) : []
    const ambiguousFields = new Set<ExtractionField>()
    const evidence: { field: ExtractionField; quote: string; page: null }[] = []

    function field(key: ExtractionField, label: string = extractionFieldLabels[key]) {
      const prefix = label.toLowerCase() + ':'
      const matches = lines.filter((line) => line.toLowerCase().startsWith(prefix))
      const values = [
        ...new Set(matches.map((line) => line.slice(prefix.length).trim()).filter(Boolean)),
      ]
      if (values.length > 1) {
        ambiguousFields.add(key)
        return null
      }
      const value = values[0]
      const quote = matches.find((line) => line.slice(prefix.length).trim() === value)
      if (value && quote) evidence.push({ field: key, quote, page: null })
      return value ?? null
    }

    const name = field('emergencyContact', 'Emergency contact name')
    const phone = field('emergencyContact', 'Emergency contact phone')
    const fields = {
      patientName: field('patientName'),
      dateOfBirth: field('dateOfBirth'),
      phone: field('phone'),
      email: field('email'),
      reasonForVisit: field('reasonForVisit'),
      allergies:
        field('allergies')
          ?.split(',')
          .map((item) => item.trim())
          .filter(Boolean) ?? null,
      medications:
        field('medications')
          ?.split(',')
          .map((item) => item.trim())
          .filter(Boolean) ?? null,
      emergencyContact:
        !ambiguousFields.has('emergencyContact') && (name || phone) ? { name, phone } : null,
    }
    return {
      model: mockProvider.model,
      usage: null,
      output: {
        ...fields,
        missingFields: extractionFieldSchema.options.filter((key) => fields[key] === null),
        ambiguousFields: [...ambiguousFields],
        evidence: evidence.filter(({ field }) => fields[field] !== null),
        administrativeSummary: fields.reasonForVisit?.slice(0, 400) ?? 'No visit reason recorded.',
      },
    }
  },
  // deno-lint-ignore require-await
  async summarize(source) {
    return { output: source.trim().slice(0, 240), model: mockProvider.model, usage: null }
  },
  // deno-lint-ignore require-await
  async generateAnswer() {
    return {
      output: 'The supplied material does not establish an answer.',
      model: mockProvider.model,
      usage: null,
    }
  },
}
