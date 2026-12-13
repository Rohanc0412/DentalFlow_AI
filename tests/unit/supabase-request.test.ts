import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchSupabase } from '../../server/utils/supabase-request'

afterEach(() => vi.unstubAllGlobals())

describe('Supabase request transport', () => {
  it('makes one attempt when the result of a write is uncertain', async () => {
    const failure = new TypeError('Synthetic network failure.')
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(failure)
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      fetchSupabase('http://127.0.0.1:54321/rest/v1/rpc/book_appointment', { method: 'POST' }),
    ).rejects.toBe(failure)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal)
  })

  it('propagates the caller abort through the combined signal', async () => {
    const controller = new AbortController()
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, options) => {
      controller.abort()
      expect(options?.signal?.aborted).toBe(true)
      return new Response(null, { status: 204 })
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchSupabase(new Request('http://127.0.0.1:54321', { signal: controller.signal }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
