<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import type { getClinicPatient } from '~/server/services/staff-patient.service'
import type { PatientPanel } from '~/shared/staff-operations.schema'
import { staffLabel, staffLocation } from '~/shared/staff-navigation'
import { formatClinicTime } from '~/shared/clinic-time'
import { APPOINTMENT_STATUS_LABELS } from '~/shared/appointment'
import { INTAKE_STATUS_LABELS, intakeRoute } from '~/shared/intake'
import { documentStatusLabel } from '~/shared/document'

const props = defineProps<{ clinic: ClinicMembership; patientId: string }>()
useHead({ title: 'Patient record | DentalFlow AI' })
const panels = {
  upcoming: 'Upcoming appointments',
  history: 'Appointment history',
  intake: 'Intake',
  documents: 'Documents',
  tasks: 'Tasks',
} satisfies Record<PatientPanel, string>
const initialPanel = useRoute().query.panel
const panel = ref<PatientPanel>(initialPanel === 'documents' ? initialPanel : 'upcoming')
const page = ref(1)
const query = computed(() => ({
  clinicId: props.clinic.clinicId,
  panel: panel.value,
  page: page.value,
}))
const { data, error, pending } = useFetch<Awaited<ReturnType<typeof getClinicPatient>>>(
  () => '/api/staff/patients/' + props.patientId,
  { query, server: false },
)

function selectPanel(next: PatientPanel) {
  page.value = 1
  panel.value = next
}
</script>

<template>
  <main class="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-7">
    <SchedulingHeader :clinic="clinic" :title="data?.patient.name ?? 'Patient profile'" />
    <NuxtLink :to="staffLocation(clinic, 'patients')" class="text-sm text-primary underline"
      >All clinic patients</NuxtLink
    >
    <p v-if="error" role="alert" class="text-error">This patient profile could not be loaded.</p>
    <template v-else>
      <div class="flex flex-wrap gap-2" aria-label="Patient records">
        <UButton
          v-for="(label, key) in panels"
          :key="key"
          :aria-pressed="panel === key"
          :variant="panel === key ? 'solid' : 'outline'"
          @click="selectPanel(key)"
          >{{ label }}</UButton
        >
      </div>
      <UButton
        v-if="panel === 'tasks'"
        :to="staffLocation(clinic, 'tasks', { patient: patientId })"
        variant="outline"
      >
        Manage patient tasks
      </UButton>
      <p v-if="pending" role="status" class="text-muted">Loading patient records…</p>
      <p v-else-if="!data?.records.length" class="text-muted">No records in this section.</p>
      <ul v-else class="grid gap-2">
        <template v-if="data.panel === 'upcoming' || data.panel === 'history'">
          <li
            v-for="visit in data.records"
            :key="visit.id"
            class="rounded-lg border border-default bg-default p-4"
          >
            <NuxtLink
              :to="staffLocation(clinic, 'appointments', { visit: visit.id })"
              class="font-medium text-primary underline"
              >{{ visit.serviceName }}</NuxtLink
            >
            <p class="mt-1 text-sm">
              {{ formatClinicTime(visit.startsAt, data.timezone) }} · {{ visit.providerName }} ·
              {{ APPOINTMENT_STATUS_LABELS[visit.status] }}
            </p>
          </li>
        </template>
        <template v-else-if="data.panel === 'intake'">
          <li
            v-for="form in data.records"
            :key="form.id ?? ''"
            class="rounded-lg border border-default bg-default p-4"
          >
            <p class="font-medium">{{ form.service_name ?? 'Appointment intake' }}</p>
            <p v-if="form.status" class="text-sm">
              {{ INTAKE_STATUS_LABELS[form.status] }} · Version {{ form.version }}
            </p>
            <NuxtLink
              v-if="form.id && form.status !== 'draft'"
              :to="intakeRoute(clinic, form.id)"
              class="text-sm text-primary underline"
              >Open intake</NuxtLink
            >
          </li>
        </template>
        <template v-else-if="data.panel === 'documents'">
          <li
            v-for="doc in data.records"
            :key="doc.id"
            class="rounded-lg border border-default bg-default p-4"
          >
            <NuxtLink
              :to="staffLocation(clinic, 'documents', { document: doc.id })"
              class="break-all font-medium text-primary underline"
              >{{ doc.original_filename ?? 'Fictional document' }}</NuxtLink
            >
            <p class="mt-1 text-sm">
              {{ documentStatusLabel(doc.processing_status, true)
              }}<template v-if="doc.ai_extractions">
                · Extraction {{ staffLabel(doc.ai_extractions.review_status) }}</template
              >
            </p>
          </li>
        </template>
        <template v-else-if="data.panel === 'tasks'">
          <li
            v-for="task in data.records"
            :key="task.id"
            class="rounded-lg border border-default bg-default p-4"
          >
            <p class="font-medium">{{ task.title }}</p>
            <p class="mt-1 text-sm">
              {{ staffLabel(task.status) }} · {{ staffLabel(task.priority) }}
            </p>
          </li>
        </template>
      </ul>
      <StaffPagePagination
        :page="page"
        :has-next-page="data?.hasNextPage ?? false"
        :pending="pending"
        @change="page = $event"
      />
    </template>
  </main>
</template>
