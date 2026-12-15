<script setup lang="ts">
import { dashboardPath, CLINIC_PORTAL_TITLES, type ClinicMembership } from '~/shared/auth.schema'
import { APPOINTMENT_STATUS_LABELS, type AppointmentList } from '~/shared/appointment'
import { formatClinicTime } from '~/shared/clinic-time'
import { INTAKE_STATUS_LABELS, intakeRoute } from '~/shared/intake'

const props = defineProps<{ clinic: ClinicMembership }>()
const viewer = useClinicViewer()
const query = { clinicId: props.clinic.clinicId }
useHead({ title: 'Patient portal | DentalFlow AI' })

const { data: visits, error: visitError } = useFetch<AppointmentList>('/api/appointments', {
  query: { ...query, upcomingOnly: 'true' },
  server: false,
})
type Inbox = {
  items: { id: string; message: string; read_at: string | null }[]
  unread: number
}
const { data: inbox, error: inboxError } = useFetch<Inbox>('/api/notifications', {
  query,
  server: false,
})
const appointment = computed(() => visits.value?.appointments[0])
const actions = [
  {
    page: 'book',
    label: 'Book an appointment',
    icon: 'i-portal-calendar',
    description: 'Find an available time.',
  },
  {
    page: 'intake',
    label: 'My patient intake',
    icon: 'i-portal-clipboard',
    description: 'Prepare for your visit.',
  },
  {
    page: 'documents',
    label: 'My documents',
    icon: 'i-portal-file',
    description: 'Upload or view supporting files.',
  },
  {
    page: 'assistant',
    label: 'Clinic assistant',
    icon: 'i-portal-message',
    description: 'Ask about clinic policies.',
  },
]

function target(page: string) {
  return { path: '/patient/' + page, query: { clinic: props.clinic.clinicId } }
}
</script>

<template>
  <main class="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-7 sm:py-9">
    <header class="surface flex flex-wrap items-end justify-between gap-4 bg-teal-50 p-5 sm:p-7">
      <div class="min-w-0">
        <p class="text-sm font-semibold text-clinic-dark">{{ clinic.clinicName }}</p>
        <h1 class="mt-1 text-sm font-semibold text-muted">Patient portal</h1>
        <h2 class="page-title mt-2 break-words">
          Welcome{{ viewer?.name ? ', ' + viewer.name : '' }}
        </h2>
        <p class="mt-2 text-sm text-muted">
          Fictional clinic. Synthetic data only. Clinical use prohibited.
        </p>
      </div>
      <NotificationBell :clinic-id="clinic.clinicId" />
    </header>

    <div class="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
      <section class="surface p-4 sm:p-6" aria-labelledby="upcoming-visit">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="upcoming-visit" class="section-title">Upcoming appointment</h2>
          <UButton
            :to="target('appointments')"
            variant="link"
            trailing-icon="i-portal-arrow"
            class="px-0"
          >
            My appointments
          </UButton>
        </div>
        <p v-if="visitError" class="mt-4 text-sm text-error" role="alert">
          Could not load your appointments.
        </p>
        <p v-else-if="!visits" class="mt-4 text-sm text-muted" role="status">
          Loading appointments…
        </p>
        <div v-else-if="appointment" class="mt-4 flex items-start gap-3 rounded-xl bg-elevated p-4">
          <span class="icon-tile"
            ><UIcon name="i-portal-calendar" class="size-5" aria-hidden="true"
          /></span>
          <div class="min-w-0 space-y-1">
            <h3 class="font-bold">{{ appointment.serviceName }}</h3>
            <p class="text-sm text-muted">
              {{ formatClinicTime(appointment.startsAt, visits.timezone) }}
            </p>
            <p class="text-sm text-muted">{{ appointment.providerName }}</p>
            <UBadge class="mt-1" variant="soft">{{
              APPOINTMENT_STATUS_LABELS[appointment.status]
            }}</UBadge>
          </div>
        </div>
        <p v-else class="empty-panel mt-4">You have no upcoming appointments.</p>

        <div
          v-if="appointment"
          class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-default pt-3"
        >
          <p class="text-sm text-muted">
            Intake ·
            {{
              appointment.intake ? INTAKE_STATUS_LABELS[appointment.intake.status] : 'Not started'
            }}
          </p>
          <UButton
            v-if="
              !appointment.intake ||
              ['draft', 'changes_requested'].includes(appointment.intake.status)
            "
            :to="intakeRoute(clinic, appointment.intake?.id)"
            variant="link"
            class="px-0"
            >{{ appointment.intake ? 'Continue intake' : 'Open intake' }}</UButton
          >
        </div>
      </section>

      <section class="surface p-4 sm:p-6" aria-labelledby="recent-notifications">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-notifications" class="section-title">Recent notifications</h2>
          <UButton
            :to="target('notifications')"
            variant="link"
            trailing-icon="i-portal-arrow"
            class="px-0"
          >
            View inbox
          </UButton>
        </div>
        <p v-if="inboxError" class="mt-4 text-sm text-error" role="alert">
          Could not load your inbox.
        </p>
        <p v-else-if="!inbox" class="mt-4 text-sm text-muted" role="status">
          Loading notifications…
        </p>
        <ul v-else-if="inbox.items.length" class="mt-2 divide-y divide-default">
          <li
            v-for="item in inbox.items.slice(0, 3)"
            :key="item.id"
            class="flex items-start justify-between gap-2 py-3 text-sm"
          >
            <span>{{ item.message }}</span>
            <UBadge v-if="!item.read_at" variant="soft" class="shrink-0">Unread</UBadge>
          </li>
        </ul>
        <p v-else class="empty-panel mt-4">Your clinic updates will appear here.</p>
      </section>
    </div>

    <section aria-labelledby="portal-actions">
      <h2 id="portal-actions" class="section-title mb-3">Quick actions</h2>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NuxtLink
          v-for="item in actions"
          :key="item.page"
          :to="target(item.page)"
          class="surface flex items-start gap-3 p-4 hover:border-clinic-accent hover:bg-teal-50"
        >
          <span class="icon-tile"
            ><UIcon :name="item.icon" class="size-5" aria-hidden="true"
          /></span>
          <span class="min-w-0">
            <span class="block font-bold">{{ item.label }}</span>
            <span class="mt-0.5 block text-sm text-muted">{{ item.description }}</span>
          </span>
        </NuxtLink>
      </div>
    </section>

    <nav
      v-if="viewer && viewer.memberships.length > 1"
      aria-label="Your clinic portals"
      class="flex flex-wrap gap-x-4 gap-y-2"
    >
      <NuxtLink
        v-for="membership in viewer.memberships"
        :key="membership.clinicId + membership.role"
        :to="dashboardPath(membership)"
        class="text-sm text-primary underline"
      >
        {{ membership.clinicName }} · {{ CLINIC_PORTAL_TITLES[membership.role] }}
      </NuxtLink>
    </nav>
  </main>
</template>
