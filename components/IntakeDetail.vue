<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import {
  appointmentAcceptsIntake,
  INTAKE_STATUS_LABELS,
  intakeRoute,
  type IntakeDetail,
} from '~/shared/intake'
import { intakeFieldErrors, intakeSubmissionSchema } from '~/shared/intake.schema'
import { formatClinicTime } from '~/shared/clinic-time'

const props = defineProps<{ clinic: ClinicMembership; id: string }>()
const staff = props.clinic.role !== 'patient'
const notice = ref('')
const { data, status, error, refresh } = useFetch<IntakeDetail>('/api/intake/' + props.id, {
  query: { clinicId: props.clinic.clinicId },
  server: false,
})
const canReview = computed(
  () =>
    staff &&
    data.value?.history[0]?.id === props.id &&
    ['submitted', 'under_review'].includes(data.value.intake.status),
)
const fieldErrors = computed(() =>
  staff && data.value
    ? intakeFieldErrors(intakeSubmissionSchema.safeParse(data.value.intake.form_data))
    : undefined,
)
const correction = computed(() => {
  const detail = data.value
  if (!detail) return null
  const draftVersion = detail.intake.version
  return (
    detail.intake.correction_request ??
    (detail.intake.status === 'draft'
      ? detail.history.find((form) => form.version === draftVersion - 1)?.correction_request
      : null)
  )
})
const closedToChanges = computed(
  () =>
    !staff &&
    data.value &&
    ['draft', 'changes_requested'].includes(data.value.intake.status) &&
    !appointmentAcceptsIntake(data.value.appointment),
)

async function submitted(id: string) {
  if (id !== props.id) {
    await navigateTo(intakeRoute(props.clinic, id), { replace: true })
    return
  }
  notice.value = 'Intake submitted for staff review.'
  await refresh()
}

async function reviewed() {
  notice.value = 'Review status saved.'
  await refresh()
}
</script>

<template>
  <main class="min-h-screen bg-elevated px-4 py-8">
    <div class="mx-auto max-w-3xl space-y-4">
      <SchedulingHeader
        :clinic="clinic"
        :title="staff ? 'Review patient intake' : 'Patient intake'"
      />
      <UButton :to="intakeRoute(clinic)" variant="outline">{{
        staff ? 'Back to review queue' : 'Back to my intake'
      }}</UButton>
      <p v-if="notice" role="status" class="text-sm text-success">{{ notice }}</p>
      <p v-if="error" role="alert" class="text-sm text-error">
        {{
          error.statusCode === 404
            ? 'This intake is unavailable.'
            : 'Intake could not be loaded. Try refreshing.'
        }}
      </p>
      <p v-else-if="!data || (status === 'pending' && !notice)" role="status" class="text-muted">
        Loading intake…
      </p>
      <article
        v-if="data && !error"
        class="space-y-5 rounded-xl border border-default bg-default p-4 sm:p-6"
      >
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-lg font-semibold">{{ data.appointment.serviceName }}</h2>
            <UBadge variant="soft">{{ INTAKE_STATUS_LABELS[data.intake.status] }}</UBadge>
          </div>
          <p class="text-sm text-muted">
            {{ formatClinicTime(data.appointment.startsAt, data.timezone) }}
          </p>
          <p class="text-sm">
            Version {{ data.intake.version
            }}<template v-if="staff"> · {{ data.appointment.patientName }}</template>
          </p>
          <p v-if="data.intake.submitted_at" class="text-sm">
            Submitted {{ formatClinicTime(data.intake.submitted_at, data.timezone) }}
          </p>
          <p v-if="data.intake.reviewed_at" class="text-sm">
            Reviewed {{ formatClinicTime(data.intake.reviewed_at, data.timezone) }}
          </p>
          <p
            v-if="!staff && !notice && data.intake.status === 'submitted'"
            role="status"
            class="text-sm text-success"
          >
            Intake submitted for staff review.
          </p>
        </div>
        <div v-if="correction" class="rounded-md border border-warning/40 p-3">
          <h2 class="font-semibold">Requested corrections</h2>
          <p class="whitespace-pre-wrap wrap-anywhere text-sm">{{ correction }}</p>
        </div>
        <p class="text-sm font-medium">
          Use fictional information only. This demonstration cannot be used for clinical care.
        </p>
        <p v-if="closedToChanges" class="text-sm text-muted">
          This appointment is closed to intake edits and submissions.
        </p>
        <PatientIntakeForm
          v-if="data.editable"
          :clinic="clinic"
          :intake="data.intake"
          @submitted="submitted"
        />
        <section v-else class="space-y-3" aria-labelledby="snapshot-heading">
          <h2 id="snapshot-heading" class="text-lg font-semibold">
            {{ data.intake.submitted_at ? 'Original submission' : 'Saved draft' }}
          </h2>
          <IntakeFormSummary :values="data.intake.form_data" :errors="fieldErrors" />
        </section>
        <section v-if="data.staffNote" class="space-y-1">
          <h2 class="font-semibold">Staff-only note</h2>
          <p class="whitespace-pre-wrap wrap-anywhere text-sm">{{ data.staffNote }}</p>
        </section>
        <IntakeReviewActions
          v-if="canReview"
          :clinic="clinic"
          :detail="data"
          @reviewed="reviewed"
        />
        <nav
          v-if="data.history.length > 1"
          class="space-y-2 border-t border-default pt-4"
          aria-label="Intake version history"
        >
          <h2 class="font-semibold">Version history</h2>
          <ul class="flex flex-wrap gap-2">
            <li v-for="version in data.history" :key="version.id">
              <UButton
                :to="intakeRoute(clinic, version.id)"
                variant="outline"
                size="sm"
                :aria-current="id === version.id ? 'page' : undefined"
              >
                Version {{ version.version }} · {{ INTAKE_STATUS_LABELS[version.status] }}
              </UButton>
            </li>
          </ul>
        </nav>
      </article>
    </div>
  </main>
</template>
