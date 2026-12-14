<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import type { Database } from '~/types/database.types'
import { formatClinicTime } from '~/shared/clinic-time'
import { staffLabel, staffLocation } from '~/shared/staff-navigation'
import { appointmentIdSchema } from '~/shared/appointment.schema'

const props = defineProps<{ clinic: ClinicMembership }>()
useHead({ title: 'Notification failures | DentalFlow AI' })
type Failure =
  Database['public']['Functions']['list_staff_notification_failures']['Returns'][number]
const clinicId = props.clinic.clinicId
const route = useRoute()
const page = ref(1)
const selection = computed(() => appointmentIdSchema.safeParse({ id: route.query.job }))
const query = computed(() => ({
  clinicId,
  page: page.value,
  jobId: selection.value.success ? selection.value.data.id : undefined,
}))
const { data, error, pending, refresh } = useFetch<{ records: Failure[]; hasNextPage: boolean }>(
  '/api/staff/notification-failures',
  { query, server: false },
)
const context = useFetch<{ timezone: string }>('/api/appointments/context', {
  query: { clinicId },
  server: false,
})
const timezone = computed(() => context.data.value?.timezone ?? 'UTC')
</script>

<template>
  <main class="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-7">
    <SchedulingHeader :clinic="clinic" title="Notification follow-up" />
    <div class="flex flex-wrap gap-2">
      <UButton variant="outline" :loading="pending" @click="refresh()">Refresh outcomes</UButton>
      <UButton
        v-if="selection.success"
        :to="staffLocation(clinic, 'notifications')"
        variant="outline"
        >All failures</UButton
      >
    </div>
    <p v-if="error" role="alert" class="text-error">Notification outcomes could not be loaded.</p>
    <p v-else-if="pending" role="status" class="text-muted">Loading notification outcomes…</p>
    <p v-else-if="!data?.records.length" class="text-muted">
      No failed or uncertain sends match this selection.
    </p>
    <ul v-else class="grid gap-2">
      <li
        v-for="job in data.records"
        :key="job.id"
        class="rounded-lg border border-default bg-default p-4"
      >
        <h2 class="font-semibold">
          {{ staffLabel(job.event_type) }} · {{ staffLabel(job.status) }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ job.attempts }} attempts · Scheduled {{ formatClinicTime(job.scheduled_at, timezone) }}
        </p>
        <p v-if="job.last_error" class="text-sm">{{ staffLabel(job.last_error) }}</p>
        <p v-if="job.status === 'uncertain'" class="mt-2 text-sm">
          Check the sender outcome before deciding how to follow up.
        </p>
        <NuxtLink
          :to="staffLocation(clinic, 'appointments', { visit: job.appointment_id })"
          class="mt-2 inline-block text-sm text-primary underline"
        >
          Appointment details
        </NuxtLink>
      </li>
    </ul>
    <StaffPagePagination
      :page="page"
      :has-next-page="data?.hasNextPage ?? false"
      :pending="pending"
      @change="page = $event"
    />
  </main>
</template>
