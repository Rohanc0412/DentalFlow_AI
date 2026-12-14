<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import type { listAuditActivity } from '~/server/services/staff-operations.service'
import { formatClinicTime } from '~/shared/clinic-time'
import { staffLabel } from '~/shared/staff-navigation'

const props = defineProps<{ clinic: ClinicMembership }>()
useHead({ title: 'Activity history | DentalFlow AI' })
const clinicId = props.clinic.clinicId
const page = ref(1)
const term = ref('')
const action = ref('')
const query = computed(() => ({ clinicId, page: page.value, action: action.value || undefined }))
const { data, error, pending } = useFetch<Awaited<ReturnType<typeof listAuditActivity>>>(
  '/api/audit-logs',
  { query, server: false },
)
const directory = useFetch<{ id: string; name: string }[]>('/api/tasks/assignees', {
  query: { clinicId },
  server: false,
})
const context = useFetch<{ timezone: string }>('/api/appointments/context', {
  query: { clinicId },
  server: false,
})
const names = computed(() => new Map(directory.data.value?.map((entry) => [entry.id, entry.name])))
const timezone = computed(() => context.data.value?.timezone ?? 'UTC')

function applyFilter() {
  page.value = 1
  action.value = term.value.trim()
}
</script>

<template>
  <main class="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-7">
    <SchedulingHeader :clinic="clinic" title="Clinic activity history" />
    <form class="flex flex-wrap items-end gap-3" @submit.prevent="applyFilter">
      <label class="grid gap-1 text-sm"
        >Event key <UInput v-model="term" placeholder="task.completed" maxlength="100"
      /></label>
      <UButton type="submit">Filter activity</UButton>
    </form>
    <p v-if="error" role="alert" class="text-error">Activity history could not be loaded.</p>
    <p v-else-if="pending" role="status" class="text-muted">Loading activity…</p>
    <p v-else-if="!data?.records.length" class="text-muted">No matching activity.</p>
    <ul v-else class="grid gap-2">
      <li
        v-for="row in data.records"
        :key="row.id"
        class="rounded-lg border border-default bg-default p-4"
      >
        <h2 class="font-medium">{{ staffLabel(row.action.replaceAll('.', ' ')) }}</h2>
        <p class="mt-1 text-sm">
          {{ formatClinicTime(row.created_at, timezone) }} ·
          {{ row.actor_id ? (names.get(row.actor_id) ?? row.actor_id) : 'System' }}
        </p>
        <p class="break-all text-sm text-muted">Record {{ row.entity_id }}</p>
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
