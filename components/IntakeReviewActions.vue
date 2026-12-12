<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import { appointmentAcceptsIntake, type IntakeDetail } from '~/shared/intake'
import { intakeReviewSchema, intakeSubmissionSchema } from '~/shared/intake.schema'

const props = defineProps<{ clinic: ClinicMembership; detail: IntakeDetail }>()
const emit = defineEmits<{ reviewed: [] }>()
const note = ref('')
const correction = ref('')
const { pending, error, submit } = useAuthForm()
const canApprove = computed(
  () => intakeSubmissionSchema.safeParse(props.detail.intake.form_data).success,
)
const canRequestChanges = computed(() => appointmentAcceptsIntake(props.detail.appointment))

async function review(action: 'start_review' | 'request_changes' | 'approve') {
  if (action === 'request_changes' && !correction.value.trim()) {
    error.value = 'Enter the corrections the patient should make.'
    return
  }
  if (action === 'approve' && !window.confirm('Approve this fictional intake submission?')) return
  const input = {
    clinicId: props.clinic.clinicId,
    revision: props.detail.intake.revision,
    action,
    ...(action === 'request_changes' ? { correction: correction.value } : {}),
    ...(action !== 'start_review' && note.value.trim() ? { staffNote: note.value } : {}),
  }
  await submit(intakeReviewSchema, input, async (body) => {
    await $fetch('/api/intake/' + props.detail.intake.id + '/review', { method: 'POST', body })
    if (action !== 'start_review') {
      note.value = ''
      correction.value = ''
    }
    emit('reviewed')
  })
}
</script>

<template>
  <section class="space-y-3 border-t border-default pt-4" aria-labelledby="review-actions">
    <h2 id="review-actions" class="text-lg font-semibold">Administrative review</h2>
    <div class="space-y-1">
      <label for="intake-staff-note" class="block text-sm font-medium"
        >Staff-only note (optional)</label
      >
      <UTextarea
        id="intake-staff-note"
        v-model="note"
        :maxlength="500"
        :disabled="pending"
        class="w-full"
      />
    </div>
    <div v-if="canRequestChanges" class="space-y-1">
      <label for="intake-correction" class="block text-sm font-medium"
        >Correction request for patient</label
      >
      <UTextarea
        id="intake-correction"
        v-model="correction"
        :maxlength="500"
        :disabled="pending"
        class="w-full"
      />
    </div>
    <p v-else class="text-sm text-muted">The appointment is closed to patient corrections.</p>
    <p v-if="!canApprove" class="text-sm text-error">
      Resolve the highlighted fields before approval.
    </p>
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    <div class="flex flex-wrap gap-2">
      <UButton
        v-if="detail.intake.status === 'submitted'"
        variant="outline"
        :disabled="pending"
        @click="review('start_review')"
        >Start review</UButton
      >
      <UButton
        v-if="canRequestChanges"
        variant="outline"
        :disabled="pending"
        @click="review('request_changes')"
        >Request changes</UButton
      >
      <UButton :disabled="pending || !canApprove" @click="review('approve')"
        >Approve intake</UButton
      >
      <span v-if="pending" role="status" class="self-center text-sm text-muted"
        >Saving review…</span
      >
    </div>
  </section>
</template>
