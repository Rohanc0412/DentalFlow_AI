import { Tiktoken } from 'js-tiktoken/lite'
import ranks from 'js-tiktoken/ranks/cl100k_base'

const tokenizer = new Tiktoken(ranks)
export const countKnowledgeTokens = (text: string) => tokenizer.encode(text, [], []).length

export type PolicyChunk = {
  position: number
  content: string
  heading: string | null
  hash: string
  tokens: number
}

export async function chunkPolicy(
  source: string,
  size = 400,
  overlap = 60,
): Promise<PolicyChunk[]> {
  if (
    !Number.isInteger(size) ||
    !Number.isInteger(overlap) ||
    size < 40 ||
    size > 400 ||
    overlap < 0 ||
    overlap >= size / 2
  ) {
    throw new RangeError('Invalid knowledge chunk settings.')
  }
  const sections: { heading: string | null; body: string[] }[] = [{ heading: null, body: [] }]
  const normalized = source.normalize('NFC').replace(/\r\n?/g, '\n').trim()
  for (const line of normalized.split('\n')) {
    const heading = /^#{1,6}\s+(\S.*)$/.exec(line.trim())?.[1]
    if (heading) sections.push({ heading: heading.trim().slice(0, 120), body: [] })
    else sections.at(-1)?.body.push(line.trim().replace(/[\t ]+/g, ' '))
  }

  const chunks: PolicyChunk[] = []
  const existing = new Set<string>()
  for (const { heading, body } of sections) {
    const content = body
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    if (!content) continue
    const encoded = tokenizer.encode(content, [], [])
    for (let start = 0; start < encoded.length;) {
      let end = Math.min(start + size, encoded.length)
      let text = tokenizer.decode(encoded.slice(start, end))
      while (
        (text.endsWith('\uFFFD') || countKnowledgeTokens(text.trim()) > size) &&
        end > start + 1
      ) {
        text = tokenizer.decode(encoded.slice(start, --end))
      }
      // Prefer a punctuation boundary in the last quarter of a nonfinal window.
      if (end < encoded.length) {
        const breaks = [...text.matchAll(/[.!?](?=\s)|\n\n/g)]
        const last = breaks.at(-1)
        const prefix = last && text.slice(0, last.index + last[0].length)
        if (prefix) {
          const boundary = countKnowledgeTokens(prefix)
          if (
            boundary >= size * 0.75 &&
            tokenizer.decode(encoded.slice(start, start + boundary)) === prefix
          ) {
            end = start + boundary
            text = prefix
          }
        }
      }
      text = text.trim()
      const key = JSON.stringify([heading, text])
      if (text && !existing.has(key)) {
        existing.add(key)
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
        const hash = Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('')
        chunks.push({
          position: chunks.length,
          content: text,
          heading,
          hash,
          tokens: countKnowledgeTokens(text),
        })
      }
      if (end === encoded.length) break
      start = Math.max(start + 1, end - overlap)
      while (start < end && tokenizer.decode(encoded.slice(start, end)).startsWith('\uFFFD'))
        start++
    }
  }
  return chunks
}
