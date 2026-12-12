<script setup lang="ts">
import type { Appointment } from '~/shared/appointment'
import type { ClinicMembership } from '~/shared/auth.schema'
import { appointmentAcceptsIntake, INTAKE_STATUS_LABELS, intakeRoute } from '~/shared/intake'
import { intakeCreateSchema } from '~/shared/intake.schema'

const props = defineProps<{ appointment: Appointment; clinic: ClinicMembership }>()
const { pending, error, submit } = useAuthForm()
const eligible = computed(() => appointmentAcceptsIntake(props.appointment))
const action = computed(() => {
  if (eligible.value && props.appointment.intake?.status === 'draft') return 'Resume intake draft'
  if (eligible.value && props.appointment.intake?.status === 'changes_requested')
    return 'Correct intake'
  return 'View intake'
})

async function startIntake() {
  await submit(
    intakeCreateSchema,
    { clinicId: props.clinic.clinicId, appointmentId: props.appointment.id },
    async (body) => {
      const result = await $fetch('/api/intake', { method: 'POST', body })
      await navigateTo(intakeRoute(props.clinic, result.id))
    },
  )
}
</script>

<template>
  <div class="space-y-2 border-t border-default pt-3">
    <div class="flex flex-wrap items-center gap-2">
      <UBadge color="neutral" variant="soft">
        Intake ·
        {{
          appointment.intake
            ? INTAKE_STATUS_LABELS[appointment.intake.status]
            : eligible
              ? 'Not started'
              : 'Closed'
        }}
      </UBadge>
      <UButton
        v-if="appointment.intake"
        :to="intakeRoute(clinic, appointment.intake.id)"
        size="sm"
        variant="outline"
        >{{ action }}</UButton
      >
      <UButton
        v-else-if="eligible"
        size="sm"
        variant="outline"
        :disabled="pending"
        :aria-busy="pending"
        @click="startIntake"
      >
        {{ pending ? 'Starting intake…' : 'Start intake' }}
      </UButton>
    </div>
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
  </div>
</template>
