<script setup lang="ts">
import { CLINIC_PORTAL_TITLES, type ClinicMembership } from '~/shared/auth.schema'
import { staffLocation } from '~/shared/staff-navigation'
import { statusChangeSchema, type AppointmentStatus } from '~/shared/appointment.schema'
import { INTAKE_STATUS_LABELS, intakeRoute } from '~/shared/intake'
import type { AnalyticsResult } from '~/shared/staff-operations.schema'
import type { AppointmentList } from '~/shared/appointment'
import type { listTasks } from '~/server/services/staff-operations.service'

const props = defineProps<{ clinic: ClinicMembership }>()
const page = ref(1)
const query = computed(() => ({ clinicId: props.clinic.clinicId, page: page.value }))
const { data, error, pending, refresh } = useFetch<{
  overview: AnalyticsResult
  schedule: AppointmentList
}>('/api/staff/dashboard', { query, server: false })
const queue = useFetch<Awaited<ReturnType<typeof listTasks>>>('/api/staff/work-queue', {
  query: { clinicId: props.clinic.clinicId },
  server: false,
})
const trend = useFetch<AnalyticsResult>('/api/analytics/appointments', {
  query: { clinicId: props.clinic.clinicId, preset: 'week' },
  server: false,
})
async function refreshOverview() {
  await Promise.all([refresh(), queue.refresh(), trend.refresh()])
}
const live = useAppointmentRealtime(props.clinic.clinicId, refreshOverview, 'operations')
const { pending: updating, error: updateError, submit } = useAuthForm()
const title = CLINIC_PORTAL_TITLES[props.clinic.role]
useHead({ title: title + ' | DentalFlow AI' })

function metricLocation(label: string) {
  const target: Record<string, [string, Record<string, string>]> = {
    'Appointments today': ['appointments', {}],
    'Checked in today': ['appointments', { status: 'checked_in' }],
    'Completed today': ['appointments', { status: 'completed' }],
    'Cancelled today': ['appointments', { status: 'cancelled' }],
    'No-show today': ['appointments', { status: 'no_show' }],
    'Upcoming today': ['appointments', { upcoming: 'true' }],
    'Intake awaiting review': ['intake', { status: 'pending_review' }],
    'Intake corrections': ['work-queue', { category: 'intake_correction' }],
    'Documents awaiting processing': ['documents', { status: 'awaiting_processing' }],
    'Document processing follow-ups': ['work-queue', { category: 'extraction_failure' }],
    'Extractions awaiting review': ['documents', { review: 'required' }],
    'Open tasks': ['work-queue', {}],
    'Overdue tasks': ['work-queue', { due: 'overdue' }],
    'Notification follow-ups': ['work-queue', { category: 'notification_failure' }],
  }
  const [destination, filters] = target[label] ?? ['analytics', {}]
  return staffLocation(props.clinic, destination, filters)
}

async function updateStatus(id: string, status: AppointmentStatus) {
  await submit(statusChangeSchema, { clinicId: props.clinic.clinicId, status }, async (body) => {
    await $fetch('/api/appointments/' + id + '/status', { method: 'PATCH', body })
    await refresh()
  })
}
</script>

<template>
  <main class="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-7">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="text-sm font-medium text-primary">{{ clinic.clinicName }}</p>
        <h1 class="mt-1 text-3xl font-semibold tracking-tight">{{ title }}</h1>
        <p class="mt-2 text-sm text-muted">
          Fictional demo. Use synthetic information only. For administrative use.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span class="text-sm text-muted" role="status">
          {{
            live === 'live'
              ? 'Live updates active'
              : live === 'retrying'
                ? 'Reconnecting live updates'
                : 'Connecting live updates'
          }}
        </span>
        <UButton variant="outline" :loading="pending" @click="refreshOverview"
          >Refresh overview</UButton
        >
      </div>
    </header>

    <p v-if="error" role="alert" class="text-error">The clinic overview could not be loaded.</p>
    <p v-else-if="!data" role="status" class="text-muted">Loading clinic operations…</p>
    <template v-else>
      <section aria-labelledby="operations-today">
        <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="operations-today" class="text-xl font-semibold">Daily operations</h2>
          <p class="text-sm text-muted">
            {{ data.overview.startDay }} · {{ data.overview.timezone }}
          </p>
        </div>
        <dl class="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div
            v-for="(value, label) in data.overview.metrics"
            :key="label"
            class="rounded-xl border border-default bg-default p-3 sm:p-4"
          >
            <dt class="text-sm">
              <NuxtLink
                :to="metricLocation(label)"
                class="font-medium text-primary hover:underline"
                >{{ label }}</NuxtLink
              >
            </dt>
            <dd class="mt-2 text-2xl font-semibold tabular-nums" :data-metric="label">
              {{ value ?? '—' }}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="today-schedule" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="today-schedule" class="text-xl font-semibold">Today's appointment schedule</h2>
          <UButton :to="staffLocation(clinic, 'appointments')" variant="outline"
            >Open schedule</UButton
          >
        </div>
        <p v-if="updateError" role="alert" class="text-error">{{ updateError }}</p>
        <p
          v-if="!data.schedule.appointments.length"
          class="rounded-lg border border-default bg-default p-4 text-muted"
        >
          No appointments are scheduled for this clinic day.
        </p>
        <div v-else class="grid gap-3 xl:grid-cols-2">
          <AppointmentCard
            v-for="visit in data.schedule.appointments"
            :key="visit.id"
            :appointment="visit"
            :timezone="data.schedule.timezone"
            :busy="updating"
            staff
            status-only
            @status="updateStatus(visit.id, $event)"
          >
            <div class="flex flex-wrap items-center gap-3 border-t border-default pt-3 text-sm">
              <UBadge variant="soft" color="neutral"
                >Intake ·
                {{
                  visit.intake ? INTAKE_STATUS_LABELS[visit.intake.status] : 'Awaiting submission'
                }}</UBadge
              >
              <NuxtLink
                v-if="visit.intake && visit.intake.status !== 'draft'"
                :to="intakeRoute(clinic, visit.intake.id)"
                class="text-primary underline"
                >Open intake</NuxtLink
              >
              <NuxtLink
                :to="staffLocation(clinic, 'appointments', { visit: visit.id })"
                class="text-primary underline"
                >Appointment details</NuxtLink
              >
              <NuxtLink
                v-if="visit.patientId"
                :to="staffLocation(clinic, 'patients/' + visit.patientId, { panel: 'documents' })"
                class="text-primary underline"
                >Patient documents</NuxtLink
              >
            </div>
          </AppointmentCard>
        </div>
        <StaffPagePagination
          :page="page"
          :has-next-page="data.schedule.hasNextPage"
          :pending="pending"
          @change="page = $event"
        />
      </section>
    </template>
    <div class="grid min-w-0 gap-4 xl:grid-cols-2">
      <section
        aria-labelledby="dashboard-work-queue"
        class="rounded-xl border border-default bg-default p-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="dashboard-work-queue" class="font-semibold">Work requiring attention</h2>
          <UButton :to="staffLocation(clinic, 'work-queue')" variant="link"
            >Open work queue</UButton
          >
        </div>
        <p v-if="queue.error.value" role="alert" class="text-sm text-error">
          The queue could not be loaded.
        </p>
        <p v-else-if="queue.pending.value" role="status" class="text-sm text-muted">
          Loading work queue…
        </p>
        <p v-else-if="!queue.data.value?.records.length" class="text-sm text-muted">
          No active administrative work.
        </p>
        <ul v-else class="mt-2 divide-y divide-default">
          <li
            v-for="item in queue.data.value.records.slice(0, 5)"
            :key="item.id"
            class="py-2 text-sm"
          >
            <p class="font-medium">{{ item.title }}</p>
            <p v-if="item.patients" class="text-muted">{{ item.patients.name }}</p>
          </li>
        </ul>
      </section>
      <AnalyticsChart
        v-if="trend.data.value?.series['Appointments by clinic day']"
        label="Appointments by clinic day · Last 7 days"
        :values="trend.data.value.series['Appointments by clinic day']"
      />
      <p v-else-if="trend.error.value" role="alert" class="text-sm text-error">
        Appointment trends could not be loaded.
      </p>
    </div>
    <section v-if="clinic.role === 'admin'" id="clinic-settings" aria-label="Clinic settings">
      <ClinicInvitationForm :clinic-id="clinic.clinicId" />
    </section>
  </main>
</template>
