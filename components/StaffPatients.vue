<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import type { listClinicPatients } from '~/server/services/staff-patient.service'
import { staffLocation } from '~/shared/staff-navigation'

const props = defineProps<{ clinic: ClinicMembership }>()
useHead({ title: 'Clinic patients | DentalFlow AI' })
const page = ref(1)
const term = ref('')
const search = ref('')
const query = computed(() => ({
  clinicId: props.clinic.clinicId,
  page: page.value,
  search: search.value,
}))
const { data, error, pending } = useFetch<Awaited<ReturnType<typeof listClinicPatients>>>(
  '/api/staff/patients',
  { query, server: false },
)

function applySearch() {
  page.value = 1
  search.value = term.value.trim()
}
</script>

<template>
  <main class="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-7">
    <SchedulingHeader :clinic="clinic" title="Clinic patients" />
    <form class="flex flex-wrap items-end gap-3" @submit.prevent="applySearch">
      <label class="grid gap-1 text-sm"
        >Patient name <UInput v-model="term" maxlength="80"
      /></label>
      <UButton type="submit">Search patients</UButton>
    </form>
    <p v-if="error" role="alert" class="text-error">The patient list could not be loaded.</p>
    <p v-else-if="pending" role="status" class="text-muted">Loading patients…</p>
    <p v-else-if="!data?.records.length" class="text-muted">No matching patients.</p>
    <ul
      v-else
      class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
    >
      <li v-for="patient in data.records" :key="patient.id">
        <NuxtLink
          :to="staffLocation(clinic, 'patients/' + patient.id)"
          class="block p-4 font-medium text-primary hover:bg-elevated"
        >
          {{ patient.name }}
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
