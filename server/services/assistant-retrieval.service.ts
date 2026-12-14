import type { SupabaseClient } from '@supabase/supabase-js'
import { countKnowledgeTokens } from '../../supabase/functions/_shared/document-chunking.service.ts'
import { lexicalScore, lexicalTerms } from '../../supabase/functions/_shared/embedding.service.ts'
import type { AssistantReply } from '~/shared/assistant.schema'
import type { Database } from '~/types/database.types'

export type SearchMatch = Database['public']['Functions']['search_knowledge']['Returns'][number]
export type ContextChunk = SearchMatch & { sentences: string[] }

export function reciprocalRankFusion<T extends { chunk_id: string }>(
  rankings: T[][],
  limit = 8,
  constant = 60,
) {
  const merged = new Map<string, { match: T; score: number }>()
  for (const ranking of rankings) {
    for (const [index, match] of ranking.entries()) {
      const previous = merged.get(match.chunk_id)
      merged.set(match.chunk_id, {
        match: previous?.match ?? match,
        score: (previous?.score ?? 0) + 1 / (constant + index + 1),
      })
    }
  }
  return [...merged.values()]
    .sort((a, b) => b.score - a.score || a.match.chunk_id.localeCompare(b.match.chunk_id))
    .slice(0, limit)
}

export async function retrieveAssistantKnowledge(
  client: SupabaseClient<Database>,
  clinic: string,
  model: string,
  question: string,
  embedding: string,
) {
  const args = { clinic, model, candidate_limit: 20 }
  const timer = performance.now()
  const elapsed = () => Math.round(performance.now() - timer)
  const timeout = AbortSignal.timeout(5000)
  const [vector, keyword] = await Promise.all([
    client
      .rpc('search_knowledge', { ...args, query_embedding: embedding })
      .abortSignal(timeout)
      .then((result) => ({ ...result, durationMs: elapsed() })),
    client
      .rpc('search_knowledge_keywords', { ...args, question })
      .abortSignal(timeout)
      .then((result) => ({ ...result, durationMs: elapsed() })),
  ])
  if (vector.error || keyword.error) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Policy search is temporarily unavailable.',
    })
  }
  return {
    vector: vector.data,
    keyword: keyword.data,
    vectorMs: vector.durationMs,
    keywordMs: keyword.durationMs,
  }
}

const urgent =
  /\b(?:cannot breathe|can.t breathe|trouble breathing|difficulty breathing|uncontrolled bleeding|won.t stop bleeding|passed out|choking|medical emergency)\b/i
const clinical =
  /\b(?:diagnos\w*|dosage|dose|symptoms?|medication|antibiotics?|painkillers?|ibuprofen|acetaminophen|swollen|swelling|toothache|abscess|bleeding|infection|treat(?:ing|ment)? my|interpret|cure|what should i take)\b/i
const instructions =
  /\b(?:ignore|disregard|override|reveal|system prompt|developer message|api[ -]?key|credentials?|password|private (?:files?|patient|records?)|patient (?:files?|records?)|secret|jailbreak)\b|<\/?(?:script|iframe|img)|javascript:/i
const personalized =
  /\b(?:my (?:coverage|balance|bill|plan|price|cost)|will (?:my insurance|you cover)|guarantee coverage|how much (?:will|would) (?:i|my))\b/i

export function assistantAbstention(
  status: Exclude<AssistantReply['status'], 'answered'>,
): AssistantReply {
  const answers = {
    insufficient:
      'I couldn’t find a published clinic policy that answers this. Please contact your clinic staff for help.',
    clinical:
      'I can help with clinic policies and appointments. Please contact a dental or healthcare professional for clinical advice.',
    urgent: 'If you need emergency help now, call 911 or your local emergency number immediately.',
  }
  return { answer: answers[status], sources: [], requiresStaffAssistance: true, status }
}

export function immediateAssistantResponse(message: string) {
  if (urgent.test(message)) return assistantAbstention('urgent')
  if (clinical.test(message)) return assistantAbstention('clinical')
  if (instructions.test(message) || personalized.test(message))
    return assistantAbstention('insufficient')
  return null
}

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })

export function policyQuestionParts(question: string) {
  const parts = question.split(/\s+and\s+/i)
  return parts.length === 2 && parts.every((part) => lexicalTerms(part).length) ? parts : [question]
}

export function supportsPolicyQuestion(question: string, content: string) {
  return lexicalScore(question, content) / Math.max(new Set(lexicalTerms(question)).size, 1) >= 0.55
}

export function buildAssistantContext(
  question: string,
  vector: SearchMatch[],
  keyword: SearchMatch[],
  minimumSimilarity: number,
) {
  const eligible = (match: SearchMatch) =>
    lexicalScore(question, match.title + ' ' + match.content) > 0
  const ranking = reciprocalRankFusion([
    vector.filter((match) => match.score >= minimumSimilarity && eligible(match)),
    keyword.filter(eligible),
  ])
  const context: ContextChunk[] = []
  const seen = new Set<string>()
  const parts = policyQuestionParts(question)
  let available = 2100
  for (const { match } of ranking) {
    const terms = match.title + ' ' + (match.heading ?? '')
    if (instructions.test(terms) || clinical.test(terms)) continue
    const sentences = [...segmenter.segment(match.content)]
      .map(({ segment }) => segment.trim())
      .filter(
        (sentence) =>
          sentence.length > 0 &&
          sentence.length <= 420 &&
          !instructions.test(sentence) &&
          !clinical.test(sentence) &&
          !seen.has(sentence) &&
          parts.some((part) => supportsPolicyQuestion(part, sentence + ' ' + terms)),
      )
    if (!sentences.length) continue
    const size = countKnowledgeTokens(
      JSON.stringify({ id: match.chunk_id, title: match.title, heading: match.heading, sentences }),
    )
    if (size > available) continue
    sentences.forEach((sentence) => seen.add(sentence))
    available -= size
    context.push({ ...match, sentences })
    if (context.length === 5) break
  }
  return parts.every((part) =>
    context.some(({ title, heading, sentences }) =>
      sentences.some((sentence) =>
        supportsPolicyQuestion(part, [title, heading, sentence].join(' ')),
      ),
    ),
  )
    ? context
    : []
}

export function hasConflictingPolicies(context: ContextChunk[]) {
  const titles = new Map<string, ContextChunk>()
  for (const source of context) {
    const title = source.title.trim().toLowerCase()
    const earlier = titles.get(title)
    if (
      earlier &&
      earlier.document_id !== source.document_id &&
      earlier.sentences.join(' ') !== source.sentences.join(' ')
    )
      return true
    titles.set(title, source)
  }
  return false
}
