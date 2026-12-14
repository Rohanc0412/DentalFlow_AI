const SUPABASE_REQUEST_TIMEOUT_MS = 10_000

// Auth and RPC operations can commit before a lost response. Let the caller handle recovery.
export function fetchSupabase(
  input: Parameters<typeof fetch>[0],
  init?: RequestInit,
): Promise<Response> {
  const timeout = AbortSignal.timeout(SUPABASE_REQUEST_TIMEOUT_MS)
  const caller = init?.signal ?? (input instanceof Request ? input.signal : null)
  const signal = caller ? AbortSignal.any([timeout, caller]) : timeout
  return fetch(input, { ...init, signal })
}
