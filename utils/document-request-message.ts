export function documentRequestMessage(error: unknown, fallback: string) {
  return error instanceof Error &&
    'statusMessage' in error &&
    typeof error.statusMessage === 'string'
    ? error.statusMessage
    : fallback
}
