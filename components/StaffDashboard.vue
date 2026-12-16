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
const refreshing = ref(false)
async function refreshOverview() {
  await Promise.all([refresh(), queue.refresh(), trend.refresh()])
}
async function refreshManually() {
  refreshing.value = true
  try {
    await refreshOverview()
  } finally {
    refreshing.value = false
  }
}
const live = useAppointmentRealtime(props.clinic.clinicId, refreshOverview, 'operations')
const { pending: updating, error: updateError, submit } = useAuthForm()
const priorityMetrics = [
  {
    label: 'Appointments today',
    displayLabel: 'Appointments today (including cancellations)',
    icon: 'i-portal-calendar',
  },
  { label: 'Upcoming today', displayLabel: 'Remaining visits today', icon: 'i-portal-clock' },
  { label: 'Intake awaiting review', icon: 'i-portal-clipboard' },
  { label: 'Open tasks', icon: 'i-portal-queue' },
]
const additionalMetrics = computed(() =>
  Object.entries(data.value?.overview.metrics ?? {}).filter(
    ([label]) => !priorityMetrics.some((item) => item.label === label),
  ),
)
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
    <header class="surface flex flex-wrap items-end justify-between gap-4 bg-teal-50 p-5 sm:p-6">
      <div>
        <p class="text-sm font-medium text-primary">{{ clinic.clinicName }}</p>
        <h1 class="page-title mt-1">{{ title }}</h1>
        <p class="mt-2 text-sm text-muted">
          Fictional clinic. Synthetic data only. Clinical use prohibited.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span
          class="rounded-full bg-default px-3 py-1 text-xs font-semibold text-muted"
          role="status"
        >
          {{
            live === 'live'
              ? 'Live updates active'
              : live === 'retrying'
                ? 'Reconnecting live updates'
                : 'Connecting live updates'
          }}
        </span>
        <UButton variant="outline" :loading="refreshing" @click="refreshManually"
          >Refresh overview</UButton
        >
      </div>
    </header>

    <p v-if="error" role="alert" class="text-error">The clinic overview could not be loaded.</p>
    <p v-else-if="!data" role="status" class="text-muted">Loading clinic operations…</p>
    <template v-else>
      <section aria-labelledby="operations-today">
        <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="operations-today" class="section-title">Daily operations</h2>
          <p class="text-sm text-muted">
            {{ data.overview.startDay }} · {{ data.overview.timezone }}
          </p>
        </div>
        <dl class="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <DashboardMetric
            v-for="item in priorityMetrics"
            :key="item.label"
            :label="item.displayLabel ?? item.label"
            :value="data.overview.metrics[item.label] ?? '—'"
            :to="metricLocation(item.label)"
            :icon="item.icon"
          />
        </dl>
        <details class="surface mt-3 p-3">
          <summary class="cursor-pointer rounded text-sm font-semibold text-primary">
            More daily metrics
          </summary>
          <dl class="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <DashboardMetric
              v-for="[label, value] in additionalMetrics"
              :key="label"
              :label="label"
              :value="value ?? '—'"
              :to="metricLocation(label)"
            />
          </dl>
        </details>
      </section>

      <section aria-labelledby="today-schedule" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="today-schedule" class="section-title">Today's appointment schedule</h2>
          <UButton :to="staffLocation(clinic, 'appointments')" variant="outline"
            >Open schedule</UButton
          >
        </div>
        <p v-if="updateError" role="alert" class="text-error">{{ updateError }}</p>
        <p v-if="!data.schedule.appointments.length" class="empty-panel">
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
      <section aria-labelledby="dashboard-work-queue" class="surface p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="dashboard-work-queue" class="section-title">Work requiring attention</h2>
          <UButton :to="staffLocation(clinic, 'work-queue')" variant="link"
            >Open work queue</UButton
          >
        </div>
        <p v-if="queue.error.value" role="alert" class="text-sm text-error">
          The queue could not be loaded.
        </p>
        <p
          v-else-if="queue.pending.value && !queue.data.value"
          role="status"
          class="text-sm text-muted"
        >
          Loading work queue…
        </p>
        <p v-else-if="!queue.data.value?.records.length" class="text-sm text-muted">
          No active administrative work.
        </p>
        <ul v-else class="mt-2 divide-y divide-default">
          <li
            v-for="item in queue.data.value.records.slice(0, 5)"
            :key="item.id"
            class="flex items-start justify-between gap-3 py-2.5 text-sm"
          >
            <div class="min-w-0">
              <p class="font-semibold break-words">{{ item.title }}</p>
              <p v-if="item.patients" class="text-muted">{{ item.patients.name }}</p>
            </div>
            <UBadge
              :color="
                item.priority === 'urgent'
                  ? 'error'
                  : item.priority === 'high'
                    ? 'warning'
                    : 'neutral'
              "
              variant="soft"
              class="shrink-0 capitalize"
            >
              {{ item.priority }}
            </UBadge>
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
