export function useAppointmentRealtime(
  clinicId: string,
  refresh: () => void | Promise<void>,
  scope?: 'operations',
) {
  const state = ref<'connecting' | 'live' | 'retrying'>('connecting')
  let source: EventSource | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let refreshTimer: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  let closed = false

  function refreshSoon() {
    if (closed || refreshTimer) return
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined
      void refresh()
    }, 250)
  }

  function connect() {
    if (closed) return
    const stream = new EventSource(
      '/api/appointments/realtime?' +
        new URLSearchParams(scope ? { clinicId, scope } : { clinicId }),
    )
    source = stream
    stream.addEventListener('ready', () => {
      if (source !== stream) return
      failures = 0
      state.value = 'live'
      refreshSoon()
    })
    stream.addEventListener('changed', refreshSoon)
    stream.addEventListener('renew', () => reconnect(0))
    stream.addEventListener('error', () =>
      reconnect(Math.min(30_000, 1_000 * 2 ** Math.min(failures++, 5))),
    )

    function reconnect(delay: number) {
      if (closed || source !== stream) return
      stream.close()
      source = undefined
      if (delay > 0) {
        state.value = 'retrying'
        refreshSoon()
      }
      retry = setTimeout(connect, delay)
    }
  }

  onMounted(connect)
  onScopeDispose(() => {
    closed = true
    source?.close()
    clearTimeout(retry)
    clearTimeout(refreshTimer)
  })
  return state
}
