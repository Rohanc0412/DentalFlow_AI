<script setup lang="ts">
import {
  APPOINTMENT_STATUS_LABELS,
  appointmentActions,
  type Appointment,
} from '~/shared/appointment'
import type { AppointmentStatus } from '~/shared/appointment.schema'
import { formatClinicTime } from '~/shared/clinic-time'

const props = defineProps<{
  appointment: Appointment
  timezone: string
  staff: boolean
  busy: boolean
  statusOnly?: boolean
}>()
defineEmits<{ reschedule: []; cancel: []; status: [status: AppointmentStatus] }>()
const actions = computed(() => appointmentActions(props.appointment, props.staff))
</script>

<template>
  <article class="surface space-y-3 p-4">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="icon-tile size-8"
          ><UIcon name="i-portal-calendar" class="size-4" aria-hidden="true"
        /></span>
        <h3 class="font-bold break-words">{{ appointment.serviceName }}</h3>
      </div>
      <UBadge
        :color="
          appointment.status === 'cancelled'
            ? 'neutral'
            : appointment.status === 'no_show'
              ? 'warning'
              : ['confirmed', 'completed'].includes(appointment.status)
                ? 'success'
                : 'primary'
        "
        variant="soft"
      >
        {{ APPOINTMENT_STATUS_LABELS[appointment.status] }}
      </UBadge>
    </div>
    <div class="space-y-1 border-t border-default pt-2.5 text-sm text-muted">
      <p>
        {{ formatClinicTime(appointment.startsAt, timezone) }} to
        {{ formatClinicTime(appointment.endsAt, timezone, false) }}
      </p>
      <p>Provider {{ appointment.providerName }}</p>
      <p v-if="staff">Patient {{ appointment.patientName }}</p>
    </div>
    <div
      v-if="actions.statuses.length || (!statusOnly && (actions.reschedule || actions.cancel))"
      class="flex flex-wrap gap-2"
    >
      <UButton
        v-if="actions.reschedule && !statusOnly"
        size="sm"
        variant="outline"
        :disabled="busy"
        @click="$emit('reschedule')"
      >
        Reschedule
      </UButton>
      <UButton
        v-if="actions.cancel && !statusOnly"
        size="sm"
        color="error"
        variant="outline"
        :disabled="busy"
        @click="$emit('cancel')"
      >
        Cancel appointment
      </UButton>
      <UButton
        v-for="status in actions.statuses"
        :key="status"
        size="sm"
        :disabled="busy"
        @click="$emit('status', status)"
      >
        {{
          status === 'confirmed'
            ? 'Confirm appointment'
            : status === 'checked_in'
              ? 'Check in'
              : status === 'completed'
                ? 'Complete appointment'
                : 'Mark no-show'
        }}
      </UButton>
    </div>
    <slot />
  </article>
</template>
