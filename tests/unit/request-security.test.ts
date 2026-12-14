import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { checkAuthWriteOrigin, readAuthBody } from '../../server/utils/auth-request'
import { readRequestBytes } from '../../server/utils/request-bytes'

const schema = z.strictObject({ label: z.string().max(20) })
const origin = 'http://127.0.0.1:3000'

function post(body: string, headers: Record<string, string> = {}) {
  const request = new IncomingMessage(new Socket())
  request.method = 'POST'
  request.url = '/api/example'
  request.headers = {
    host: '127.0.0.1:3000',
    origin,
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(body)),
    ...headers,
  }
  const event = new H3Event(request, new ServerResponse(request))
  event.web = { request: new Request(origin, { method: 'POST', body }) }
  return event
}

afterEach(() => vi.useRealTimers())

describe('JSON write boundary', () => {
  it('validates the actual UTF-8 body and allows the expected origin', async () => {
    const event = post('{"label":"Fictional café"}')
    expect(() => checkAuthWriteOrigin(event)).not.toThrow()
    await expect(readAuthBody(event, schema)).resolves.toEqual({ label: 'Fictional café' })
  })

  it('rejects an absent or foreign origin before consuming a body', () => {
    for (const supplied of ['', 'https://example.invalid']) {
      expect(() => checkAuthWriteOrigin(post('{}', { origin: supplied }))).toThrow(
        'Request origin is not allowed.',
      )
    }
  })

  it.each([
    ['{}', { 'content-length': '0' }, 400],
    ['{}', { 'content-length': '9000' }, 413],
    ['{}', { 'content-length': '1' }, 413],
    ['{}', { 'content-length': '3' }, 400],
    ['{}', { 'content-type': 'application/jsonl' }, 415],
    ['{}', { 'content-encoding': 'gzip' }, 415],
    ['{malformed', {}, 400],
    ['{"label":"Fictional","role":"owner"}', {}, 400],
  ])('rejects a malformed or oversized body %#', async (body, headers, statusCode) => {
    await expect(readAuthBody(post(body, headers), schema)).rejects.toMatchObject({ statusCode })
  })
})

it('cancels a stalled request stream at the deadline', async () => {
  vi.useFakeTimers()
  const event = post('{}')
  const cancel = vi.fn()
  const body = new ReadableStream<Uint8Array>({ cancel })
  const options = { method: 'POST', body, duplex: 'half' as const }
  const request = new Request(origin, options)
  event.web = { request }
  const failure = expect(readRequestBytes(event, 4, 200)).rejects.toMatchObject({ statusCode: 408 })
  await vi.advanceTimersByTimeAsync(200)
  await failure
  expect(cancel).toHaveBeenCalledTimes(1)
})
