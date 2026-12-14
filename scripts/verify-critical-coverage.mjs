import { readFileSync } from 'node:fs'
import { relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const report = JSON.parse(
  readFileSync(new URL('../coverage/coverage-summary.json', import.meta.url), 'utf8'),
)
const criticalFiles = [
  'server/utils/auth.ts',
  'server/utils/auth-request.ts',
  'server/utils/request-bytes.ts',
  'server/utils/supabase-request.ts',
  'server/utils/api-rate-limit.ts',
  'server/schemas/runtime-config.schema.ts',
  'shared/auth.schema.ts',
  'shared/appointment.schema.ts',
  'shared/appointment.ts',
  'shared/clinic-time.ts',
  'shared/intake.schema.ts',
  'shared/document.schema.ts',
  'shared/assistant.schema.ts',
  'shared/notification.schema.ts',
  'shared/staff-operations.schema.ts',
  'server/services/availability.service.ts',
  'server/services/appointment.service.ts',
  'server/services/document-job.service.ts',
  'server/services/assistant-retrieval.service.ts',
  'server/services/grounded-answer.service.ts',
  'server/services/assistant.service.ts',
  'server/services/staff-operations.service.ts',
  'server/services/staff-patient.service.ts',
  'supabase/functions/process-document/index.ts',
  'supabase/functions/dispatch-notifications/index.ts',
  'supabase/functions/_shared/notification-dispatch.service.ts',
  'supabase/functions/_shared/worker-mode.ts',
  'supabase/functions/_shared/ai-config.ts',
  'supabase/functions/_shared/extraction.service.ts',
  'supabase/functions/_shared/http-ai.provider.ts',
  'supabase/functions/_shared/mock-ai.provider.ts',
  'supabase/functions/_shared/document-preparation.service.ts',
  'supabase/functions/_shared/document-chunking.service.ts',
  'supabase/functions/_shared/embedding.service.ts',
  'supabase/functions/_shared/notification-email.ts',
  'aws/notification-lambda/index.ts',
  'aws/notification-lambda/notification-template.ts',
  'aws/notification-lambda/ses-email.provider.ts',
]
const coverageByFile = new Map(
  Object.entries(report)
    .filter(([path]) => path !== 'total')
    .map(([path, coverage]) => [relative(projectRoot, path).split(sep).join('/'), coverage]),
)
const missing = criticalFiles.filter((path) => !coverageByFile.has(path))
if (missing.length) {
  throw new Error(`Critical files missing from the coverage report: ${missing.join(', ')}`)
}

const lineTarget = 85
for (const metric of ['statements', 'branches', 'functions', 'lines']) {
  let covered = 0
  let total = 0
  for (const path of criticalFiles) {
    const counts = coverageByFile.get(path)[metric]
    covered += counts.covered
    total += counts.total
  }
  const percentage = (100 * covered) / total
  console.log(`Critical ${metric}: ${covered}/${total} (${percentage.toFixed(2)}%)`)
  if (metric === 'lines' && !(percentage >= lineTarget)) {
    console.error(`Critical line coverage must reach ${lineTarget}%.`)
    process.exitCode = 1
  }
}
