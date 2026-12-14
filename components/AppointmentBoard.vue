<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import {
  APPOINTMENT_STATUS_LABELS,
  type Appointment,
  type AppointmentList,
  type SchedulingProvider,
} from '~/shared/appointment'
import {
  clinicQuerySchema,
  appointmentIdSchema,
  appointmentStatusSchema,
  statusChangeSchema,
  type AppointmentStatus,
} from '~/shared/appointment.schema'
import { clinicDate } from '~/shared/clinic-time'

const props = defineProps<{ clinic: ClinicMembership; intakeOverview?: boolean }>()
const staff = props.clinic.role !== 'patient'
const clinicQuery = { clinicId: props.clinic.clinicId }
const route = useRoute()
const filteredVisit = computed(() => {
  const result = appointmentIdSchema.safeParse({ id: route.query.visit })
  return staff && result.success ? result.data.id : undefined
})
const view = ref<'upcoming' | 'history'>('upcoming')
const startDate = ref('')
const days = ref(1)
const providerId = ref('')
const initialStatus = appointmentStatusSchema.safeParse(route.query.status)
const status = ref<AppointmentStatus | ''>(staff && initialStatus.success ? initialStatus.data : '')
const searchInput = ref('')
const search = ref('')
const page = ref(1)
const editing = ref<Appointment>()
const showBooking = ref(false)
const showSettings = ref(false)
const notice = ref('')
const { pending, error, submit } = useAuthForm()
const query = computed(() => ({
  ...clinicQuery,
  appointmentId: filteredVisit.value,
  upcomingOnly: staff && route.query.upcoming === 'true' ? 'true' : undefined,
  startDate: staff && !filteredVisit.value ? startDate.value || undefined : undefined,
  days: days.value,
  providerId: providerId.value || undefined,
  status: status.value || undefined,
  search: search.value || undefined,
  view: staff ? undefined : view.value,
  page: page.value,
}))
const listing = useFetch<AppointmentList>('/api/appointments', { query, server: false })
const providers = useFetch<SchedulingProvider[]>('/api/providers', {
  query: clinicQuery,
  server: false,
  immediate: staff,
})
const realtime = useAppointmentRealtime(props.clinic.clinicId, listing.refresh)
const timezone = computed(() => listing.data.value?.timezone ?? '')
const byDay = computed(() =>
  Map.groupBy(listing.data.value?.appointments ?? [], (visit) =>
    clinicDate(visit.startsAt, timezone.value),
  ),
)
watch(
  timezone,
  (zone) => {
    if (staff && zone && !startDate.value) startDate.value = clinicDate(new Date(), zone)
  },
  { immediate: true },
)
watch([view, startDate, days, providerId, status, search], () => {
  page.value = 1
})

function beginReschedule(visit: Appointment) {
  notice.value = ''
  editing.value = visit
}

async function saved() {
  if (editing.value) {
    notice.value = 'Appointment rescheduled.'
    editing.value = undefined
  }
  await listing.refresh()
}

async function cancel(visit: Appointment) {
  if (!window.confirm(`Cancel this ${visit.serviceName.toLowerCase()} appointment?`)) return
  notice.value = ''
  await submit(clinicQuerySchema, clinicQuery, async (body) => {
    await $fetch(`/api/appointments/${visit.id}/cancel`, { method: 'POST', body })
    notice.value = 'Appointment cancelled.'
  })
  await listing.refresh()
}

async function updateStatus(visit: Appointment, next: AppointmentStatus) {
  notice.value = ''
  await submit(statusChangeSchema, { ...clinicQuery, status: next }, async (body) => {
    await $fetch(`/api/appointments/${visit.id}/status`, { method: 'PATCH', body })
    notice.value = `Appointment marked ${APPOINTMENT_STATUS_LABELS[next].toLowerCase()}.`
  })
  await listing.refresh()
}
</script>

<template>
  <main class="min-h-screen bg-elevated px-4 py-8">
    <div class="mx-auto max-w-5xl space-y-5">
      <SchedulingHeader
        :clinic="clinic"
        :title="
          staff ? 'Clinic appointments' : intakeOverview ? 'My patient intake' : 'My appointments'
        "
      />
      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="filteredVisit"
          :to="{ path: route.path, query: { clinic: clinic.clinicId } }"
          variant="outline"
        >
          Clear appointment selection
        </UButton>
        <template v-if="staff">
          <UButton
            :variant="showBooking ? 'outline' : 'solid'"
            @click="
              () => {
                showBooking = !showBooking
              }
            "
          >
            {{ showBooking ? 'Close booking form' : 'Book for a patient' }}
          </UButton>
          <UButton
            variant="outline"
            @click="
              () => {
                showSettings = !showSettings
              }
            "
          >
            {{ showSettings ? 'Close scheduling settings' : 'Manage services and availability' }}
          </UButton>
        </template>
        <template v-else>
          <UButton :to="{ path: '/patient/book', query: { clinic: clinic.clinicId } }"
            >Book an appointment</UButton
          >
          <UButton
            :variant="view === 'upcoming' ? 'solid' : 'outline'"
            :aria-pressed="view === 'upcoming'"
            @click="
              () => {
                view = 'upcoming'
              }
            "
            >Upcoming</UButton
          >
          <UButton
            :variant="view === 'history' ? 'solid' : 'outline'"
            :aria-pressed="view === 'history'"
            @click="
              () => {
                view = 'history'
              }
            "
            >Previous appointments</UButton
          >
        </template>
      </div>

      <AppointmentBookingForm
        v-if="showBooking"
        :clinic-id="clinic.clinicId"
        staff
        @saved="saved"
      />
      <SchedulingSettings
        v-if="showSettings && timezone"
        :clinic-id="clinic.clinicId"
        :timezone="timezone"
      />
      <section v-if="editing" class="space-y-3" aria-labelledby="reschedule-heading">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="reschedule-heading" class="text-lg font-semibold">Reschedule appointment</h2>
          <UButton variant="outline" @click="editing = undefined">Close reschedule</UButton>
        </div>
        <AppointmentBookingForm
          :key="editing.id"
          :clinic-id="clinic.clinicId"
          :appointment="editing"
          :staff="staff"
          @saved="saved"
        />
      </section>

      <form
        v-if="staff"
        class="grid gap-3 rounded-xl border border-default bg-default p-4 sm:grid-cols-2 lg:grid-cols-4"
        @submit.prevent="search = searchInput"
      >
        <label class="grid gap-1 text-sm font-medium">
          Schedule date
          <input
            v-model="startDate"
            type="date"
            class="w-full rounded-md border border-default bg-default p-2"
          />
        </label>
        <label class="grid gap-1 text-sm font-medium">
          Schedule view
          <select v-model.number="days" class="rounded-md border border-default bg-default p-2">
            <option :value="1">Daily</option>
            <option :value="7">Weekly</option>
          </select>
        </label>
        <label class="grid gap-1 text-sm font-medium">
          Filter by provider
          <select
            v-model="providerId"
            class="min-w-0 rounded-md border border-default bg-default p-2"
          >
            <option value="">All providers</option>
            <option
              v-for="provider in providers.data.value"
              :key="provider.id"
              :value="provider.id"
            >
              {{ provider.name }}
            </option>
          </select>
        </label>
        <label class="grid gap-1 text-sm font-medium">
          Filter by status
          <select v-model="status" class="rounded-md border border-default bg-default p-2">
            <option value="">All statuses</option>
            <option v-for="(label, key) in APPOINTMENT_STATUS_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
        <div class="flex flex-wrap items-end gap-2 sm:col-span-2">
          <label for="appointment-search" class="grid grow gap-1 text-sm font-medium"
            >Search by patient name
            <input
              id="appointment-search"
              v-model="searchInput"
              maxlength="80"
              class="w-full rounded-md border border-default bg-default p-2"
            />
          </label>
          <UButton type="submit" variant="outline">Search appointments</UButton>
        </div>
        <p v-if="providers.error.value" role="alert" class="text-error sm:col-span-2">
          Provider filters could not be loaded.
        </p>
      </form>

      <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <p v-if="timezone">Clinic time zone {{ timezone }}</p>
        <div class="flex items-center gap-2">
          <span role="status">{{
            realtime === 'live'
              ? 'Live updates on'
              : realtime === 'retrying'
                ? 'Reconnecting live updates…'
                : 'Connecting live updates…'
          }}</span>
          <UButton size="sm" variant="outline" @click="listing.refresh()"
            >Refresh appointments</UButton
          >
        </div>
      </div>
      <p v-if="notice" role="status" class="font-medium text-success">{{ notice }}</p>
      <p v-if="error" role="alert" class="text-error">{{ error }}</p>
      <p v-if="listing.error.value" role="alert" class="text-error">
        Appointments could not be loaded. Try refreshing.
      </p>
      <p v-else-if="listing.pending.value" role="status" class="text-muted">
        Loading appointments…
      </p>
      <p v-else-if="byDay.size === 0" class="text-muted">No appointments match this view.</p>
      <section v-for="[day, visits] in byDay" :key="day" class="space-y-2">
        <h2 class="font-medium">
          <time :datetime="day">{{ day }}</time>
        </h2>
        <div class="grid gap-3 md:grid-cols-2">
          <AppointmentCard
            v-for="visit in visits"
            :key="visit.id"
            :appointment="visit"
            :timezone="timezone"
            :staff="staff"
            :busy="pending"
            @reschedule="beginReschedule(visit)"
            @cancel="cancel(visit)"
            @status="updateStatus(visit, $event)"
          >
            <AppointmentIntakeLink v-if="!staff" :appointment="visit" :clinic="clinic" />
          </AppointmentCard>
        </div>
      </section>
      <div v-if="page > 1 || listing.data.value?.hasNextPage" class="flex items-center gap-3">
        <UButton
          variant="outline"
          :disabled="page === 1"
          @click="
            () => {
              page--
            }
          "
          >Previous page</UButton
        >
        <span>Page {{ page }}</span>
        <UButton
          variant="outline"
          :disabled="!listing.data.value?.hasNextPage"
          @click="
            () => {
              page++
            }
          "
          >Next page</UButton
        >
      </div>
    </div>
  </main>
</template>
