<script setup lang="ts">
import { clinicDate } from '~/shared/clinic-time'
import type { ClinicMembership } from '~/shared/auth.schema'
import type { SchedulingProvider, SchedulingService } from '~/shared/appointment'
import { APPOINTMENT_STATUS_LABELS } from '~/shared/appointment'
import {
  analyticsQuerySchema,
  type AnalyticsInput,
  type AnalyticsResult,
  type AnalyticsSection,
} from '~/shared/staff-operations.schema'

const props = defineProps<{ clinic: ClinicMembership }>()
useHead({ title: 'Clinic analytics | DentalFlow AI' })
const sections: { value: AnalyticsSection; label: string }[] = [
  { value: 'appointments', label: 'Appointments' },
  { value: 'intake', label: 'Intake' },
  { value: 'automation', label: 'AI and automation' },
  { value: 'notifications', label: 'Notifications' },
  { value: 'tasks', label: 'Tasks' },
]
const section = ref<AnalyticsSection>('appointments')
const clinicId = props.clinic.clinicId
const applied = ref<AnalyticsInput>({ clinicId, preset: 'week' })
const range = ref<AnalyticsInput['preset'] | 'custom'>('week')
const startDay = ref('')
const endDay = ref('')
const providerId = ref('')
const serviceId = ref('')
const status = ref('')
const filterError = ref('')
const query = computed(() => ({
  ...applied.value,
  providerId: section.value === 'appointments' ? applied.value.providerId : undefined,
  serviceId: section.value === 'appointments' ? applied.value.serviceId : undefined,
  status: section.value === 'appointments' ? applied.value.status : undefined,
}))
const { data, error, pending, refresh } = useFetch<AnalyticsResult>(
  () => '/api/analytics/' + section.value,
  {
    query,
    server: false,
  },
)
const providers = useFetch<SchedulingProvider[]>('/api/providers', {
  query: { clinicId },
  server: false,
})
const services = useFetch<SchedulingService[]>('/api/services', {
  query: { clinicId },
  server: false,
})
const totalRange = computed(() =>
  data.value ? data.value.startDay + ' to ' + data.value.endDay : '',
)

function chooseRange() {
  if (range.value !== 'custom') return
  const today = data.value ? clinicDate(new Date(), data.value.timezone) : ''
  startDay.value ||= data.value?.startDay ?? today
  endDay.value ||= data.value?.endDay ?? today
}

function applyFilters() {
  const parsed = analyticsQuerySchema.safeParse({
    clinicId,
    preset: range.value === 'custom' ? 'today' : range.value,
    startDay: range.value === 'custom' ? startDay.value : undefined,
    endDay: range.value === 'custom' ? endDay.value : undefined,
    providerId: providerId.value || undefined,
    serviceId: serviceId.value || undefined,
    status: status.value || undefined,
  })
  filterError.value = parsed.success
    ? ''
    : 'Enter valid dates in a range of at most 93 clinic days.'
  if (parsed.success) applied.value = parsed.data
}
</script>

<template>
  <main class="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-7">
    <SchedulingHeader :clinic="clinic" title="Operational analytics" />
    <div class="flex flex-wrap gap-2" aria-label="Analytics sections">
      <UButton
        v-for="item in sections"
        :key="item.value"
        :aria-pressed="section === item.value"
        :variant="section === item.value ? 'solid' : 'outline'"
        @click="
          () => {
            section = item.value
          }
        "
      >
        {{ item.label }}
      </UButton>
    </div>
    <form
      class="flex flex-wrap items-end gap-3 rounded-xl border border-default bg-default p-4"
      @submit.prevent="applyFilters"
    >
      <label class="grid gap-1 text-sm"
        >Date range
        <select
          v-model="range"
          class="rounded-md border border-default bg-default p-2"
          @change="chooseRange"
        >
          <option value="today">Today</option>
          <option value="week">Last 7 days</option>
          <option value="month">Last 30 days</option>
          <option value="current-month">Current month to date</option>
          <option value="custom">Custom</option>
        </select>
      </label>
      <template v-if="range === 'custom'">
        <label class="grid gap-1 text-sm"
          >Start date <UInput v-model="startDay" type="date" required
        /></label>
        <label class="grid gap-1 text-sm"
          >End date <UInput v-model="endDay" type="date" required
        /></label>
      </template>
      <template v-if="section === 'appointments'">
        <label class="grid min-w-0 gap-1 text-sm"
          >Provider
          <select
            v-model="providerId"
            class="max-w-full rounded-md border border-default bg-default p-2"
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
        <label class="grid min-w-0 gap-1 text-sm"
          >Service
          <select
            v-model="serviceId"
            class="max-w-full rounded-md border border-default bg-default p-2"
          >
            <option value="">All services</option>
            <option v-for="service in services.data.value" :key="service.id" :value="service.id">
              {{ service.name }}
            </option>
          </select>
        </label>
        <label class="grid gap-1 text-sm"
          >Appointment status
          <select v-model="status" class="rounded-md border border-default bg-default p-2">
            <option value="">All statuses</option>
            <option v-for="(label, key) in APPOINTMENT_STATUS_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
      </template>
      <UButton type="submit">Apply filters</UButton>
      <UButton variant="outline" :loading="pending" @click="refresh()">Refresh analytics</UButton>
    </form>
    <p v-if="filterError" role="alert" class="text-error">{{ filterError }}</p>
    <p v-if="error" role="alert" class="text-error">
      Analytics could not be loaded. Check the selected filters and refresh.
    </p>
    <p v-else-if="pending || !data" role="status" class="text-muted">Loading analytics…</p>
    <template v-else>
      <p class="text-sm text-muted">{{ totalRange }} · {{ data.timezone }}</p>
      <p v-if="section === 'appointments'" class="text-sm text-muted">
        Rates use elapsed visits with a final outcome. Utilization uses booked time within available
        hours.
      </p>
      <p v-if="section === 'notifications'" class="text-sm text-muted">
        Acceptance records that a sender accepted the message. Delivery requires a separate event.
      </p>
      <p v-if="section === 'automation'" class="text-sm text-muted">
        Approval reflects a staff review decision. Estimated costs use recorded live usage.
      </p>
      <dl class="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
        <div
          v-for="(value, label) in data.metrics"
          :key="label"
          class="rounded-xl border border-default bg-default p-3 sm:p-4"
        >
          <dt class="text-sm font-medium">{{ label }}</dt>
          <dd class="mt-2 text-xl font-semibold tabular-nums" :data-metric="label">
            {{ value === null ? 'Unavailable' : value.toLocaleString('en-US') }}
          </dd>
        </div>
      </dl>
      <div class="grid min-w-0 gap-4 xl:grid-cols-2">
        <AnalyticsChart
          v-for="(values, label) in data.series"
          :key="label"
          :label="label"
          :values="values"
        />
      </div>
    </template>
  </main>
</template>
