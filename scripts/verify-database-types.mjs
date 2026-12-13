import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const workdir = process.env.DENTALFLOW_SUPABASE_WORKDIR
const localProject = workdir ? ['--workdir', workdir] : []
const generated = spawnSync(
  process.execPath,
  [
    process.env.npm_execpath,
    'exec',
    '--no',
    '--',
    'supabase',
    ...localProject,
    'gen',
    'types',
    'typescript',
    '--local',
  ],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
)

if (generated.status !== 0) {
  throw new Error('Could not generate types from local Supabase.', { cause: generated.error })
}

// Supabase has emitted different line endings and trailing newlines across platforms.
const normalize = (source) => source.replaceAll('\r\n', '\n').replace(/\n+$/, '')
const committed = readFileSync(new URL('../types/database.types.ts', import.meta.url), 'utf8')
if (normalize(generated.stdout) !== normalize(committed)) {
  throw new Error(
    'Database types differ. Regenerate types/database.types.ts from local migrations.',
  )
}
console.log('Generated local database types match the checked-in snapshot.')
