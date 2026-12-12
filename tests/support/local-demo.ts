import { execFileSync } from 'node:child_process'

function loopbackOrigin(value: string | undefined, defaultPort: number) {
  const port = value === undefined ? defaultPort : Number(value)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('A valid local test port is required.')
  }
  return `http://127.0.0.1:${port}`
}

export const appOrigin = loopbackOrigin(process.env.DENTALFLOW_E2E_PORT, 3000)
export const inbox = loopbackOrigin(process.env.DENTALFLOW_E2E_INBOX_PORT, 54324)

export function localSql(sql: string, variables: Record<string, string> = {}) {
  const project = process.env.DENTALFLOW_E2E_PROJECT ?? 'dentalflow-ai'
  if (!/^dentalflow-ai(?:-[a-z0-9-]+)?$/.test(project)) {
    throw new Error('Expected a local DentalFlow Supabase Docker project.')
  }
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'supabase_db_' + project,
      'psql',
      '-U',
      'postgres',
      '-AtXq',
      '-v',
      'ON_ERROR_STOP=1',
      ...Object.entries(variables).flatMap(([key, value]) => ['-v', `${key}=${value}`]),
    ],
    { input: sql, encoding: 'utf8' },
  ).trim()
}

export function demoPassword(id: number) {
  return `LocalDemo!20000000-0000-4000-8000-00000000000${id}`
}
