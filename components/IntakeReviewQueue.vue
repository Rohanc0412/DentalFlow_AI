<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import { formatClinicTime } from '~/shared/clinic-time'
import { INTAKE_STATUS_LABELS, intakeRoute, type IntakeList } from '~/shared/intake'
import type { IntakeStatus } from '~/shared/intake.schema'
import { intakeStatusSchema } from '~/shared/intake.schema'

const props = defineProps<{ clinic: ClinicMembership }>()
const statuses = (Object.keys(INTAKE_STATUS_LABELS) as IntakeStatus[]).filter(
  (value) => value !== 'draft',
)
const searchInput = ref('')
const search = ref('')
const route = useRoute()
const initialStatus = intakeStatusSchema.safeParse(route.query.status)
const selectedStatus = ref<IntakeStatus | 'pending_review' | ''>(
  route.query.status === 'pending_review'
    ? 'pending_review'
    : initialStatus.success
      ? initialStatus.data
      : '',
)
const page = ref(1)
const { data, pending, error, refresh } = useFetch<IntakeList>('/api/intake', {
  query: computed(() => ({
    clinicId: props.clinic.clinicId,
    page: page.value,
    status: selectedStatus.value || undefined,
    search: search.value || undefined,
  })),
  server: false,
})

function applySearch() {
  page.value = 1
  search.value = searchInput.value.trim()
}

function changePage(offset: number) {
  page.value += offset
}
</script>

<template>
  <main class="min-h-screen bg-elevated px-4 py-8">
    <div class="mx-auto max-w-5xl space-y-5">
      <SchedulingHeader :clinic="clinic" title="Intake review queue" />
      <form
        class="flex flex-wrap items-end gap-3 rounded-xl border border-default bg-default p-4"
        @submit.prevent="applySearch"
      >
        <div class="min-w-0 flex-1 basis-48 space-y-1">
          <label for="intake-search" class="block text-sm font-medium"
            >Search by patient name</label
          >
          <UInput id="intake-search" v-model="searchInput" maxlength="80" class="w-full" />
        </div>
        <div class="space-y-1">
          <label for="intake-status" class="block text-sm font-medium">Intake status</label>
          <select
            id="intake-status"
            v-model="selectedStatus"
            class="rounded-md border border-default bg-default p-2 text-sm"
            @change="page = 1"
          >
            <option value="">All statuses</option>
            <option value="pending_review">Awaiting review</option>
            <option v-for="value in statuses" :key="value" :value="value">
              {{ INTAKE_STATUS_LABELS[value] }}
            </option>
          </select>
        </div>
        <UButton type="submit" variant="outline">Search</UButton>
        <UButton type="button" variant="outline" @click="refresh()">Refresh queue</UButton>
      </form>
      <p v-if="error" role="alert" class="text-error">The review queue could not be loaded.</p>
      <p v-else-if="pending" role="status" class="text-muted">Loading submitted intake forms…</p>
      <p v-else-if="!data?.forms.length" class="text-muted">
        No intake submissions match this view.
      </p>
      <ul v-else class="grid gap-3 md:grid-cols-2">
        <li
          v-for="form in data.forms"
          :key="form.id"
          class="space-y-2 rounded-xl border border-default bg-default p-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <h2 class="font-semibold wrap-anywhere">{{ form.patientName }}</h2>
            <UBadge variant="soft">{{ INTAKE_STATUS_LABELS[form.status] }}</UBadge>
          </div>
          <div class="space-y-1 text-sm">
            <p>{{ form.serviceName }} · {{ formatClinicTime(form.startsAt, data.timezone) }}</p>
            <p v-if="form.submittedAt">
              Submitted {{ formatClinicTime(form.submittedAt, data.timezone) }}
            </p>
            <p>Version {{ form.version }}</p>
            <p :class="form.invalidFields ? 'text-error' : 'text-muted'">
              {{
                form.invalidFields
                  ? `${form.invalidFields} missing or invalid fields`
                  : 'Required fields complete'
              }}
            </p>
          </div>
          <UButton :to="intakeRoute(clinic, form.id)" variant="outline" size="sm"
            >Open intake</UButton
          >
        </li>
      </ul>
      <div v-if="page > 1 || data?.hasNextPage" class="flex flex-wrap items-center gap-3">
        <UButton variant="outline" :disabled="page === 1 || pending" @click="changePage(-1)"
          >Previous page</UButton
        >
        <span>Page {{ page }}</span>
        <UButton variant="outline" :disabled="!data?.hasNextPage || pending" @click="changePage(1)"
          >Next page</UButton
        >
      </div>
    </div>
  </main>
</template>
