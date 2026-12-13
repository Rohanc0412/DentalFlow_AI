<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import { documentIdSchema } from '~/shared/document.schema'
import { documentStatusLabel, type DocumentList, type DocumentStatus } from '~/shared/document'

const props = defineProps<{ clinic: ClinicMembership }>()
const route = useRoute()
const staff = computed(() => props.clinic.role !== 'patient')
const title = computed(() => (staff.value ? 'Clinic documents' : 'My documents'))
const selected = computed(() => documentIdSchema.safeParse({ id: route.query.document }))
const page = ref(1)
const status = ref<DocumentStatus | 'awaiting_processing' | undefined>(
  staff.value && route.query.review === 'required'
    ? 'review_required'
    : staff.value &&
        (route.query.status === 'failed' || route.query.status === 'awaiting_processing')
      ? route.query.status
      : undefined,
)
const search = ref('')
const appliedSearch = ref('')
const processingStatuses = [
  'pending',
  'processing',
  'review_required',
  'approved',
  'failed',
] as const
const query = computed(() => ({
  clinicId: props.clinic.clinicId,
  page: page.value,
  status: status.value,
  search: appliedSearch.value || undefined,
}))
const {
  data,
  status: listStatus,
  refresh,
} = useFetch<DocumentList>('/api/documents', {
  query,
  server: false,
})

function filterDocuments() {
  page.value = 1
  appliedSearch.value = search.value.trim()
}

function changePage(offset: number) {
  page.value += offset
}

function showReviewQueue() {
  status.value = 'review_required'
  page.value = 1
}

const listLocation = computed(() => ({
  path: route.path,
  query: { clinic: props.clinic.clinicId },
}))
</script>

<template>
  <main class="min-h-screen bg-elevated px-4 py-8">
    <div class="mx-auto max-w-5xl space-y-5">
      <SchedulingHeader :clinic="clinic" :title="title" />
      <template v-if="route.query.document !== undefined">
        <UButton :to="listLocation" variant="link" class="px-0">Back to documents</UButton>
        <DocumentDetail
          v-if="selected.success"
          :key="selected.data.id"
          :document-id="selected.data.id"
          :clinic-id="clinic.clinicId"
          :staff="staff"
          @removed="refresh()"
        />
        <p v-else role="alert" class="text-error">The document is unavailable.</p>
      </template>
      <template v-else>
        <template v-if="!staff && data">
          <DocumentUploader
            v-if="data.uploadEnabled"
            :clinic-id="clinic.clinicId"
            @uploaded="refresh()"
          />
          <p v-else class="text-sm text-muted">Document uploads are disabled for this demo.</p>
        </template>
        <div class="flex flex-wrap items-end gap-3">
          <UButton v-if="staff" variant="outline" @click="showReviewQueue">
            Awaiting review
          </UButton>
          <form
            v-if="staff"
            class="flex flex-wrap items-end gap-2"
            @submit.prevent="filterDocuments"
          >
            <div>
              <label for="document-search" class="block text-sm font-medium">Filename</label>
              <UInput id="document-search" v-model="search" maxlength="80" />
            </div>
            <UButton type="submit" variant="outline">Search</UButton>
          </form>
          <div>
            <label for="document-status" class="block text-sm font-medium">Processing status</label>
            <select
              id="document-status"
              v-model="status"
              class="rounded border border-default bg-default p-2 text-sm"
              @change="page = 1"
            >
              <option :value="undefined">All statuses</option>
              <option value="awaiting_processing">Awaiting processing</option>
              <option v-for="value in processingStatuses" :key="value" :value="value">
                {{ documentStatusLabel(value, staff) }}
              </option>
            </select>
          </div>
          <UButton color="neutral" variant="outline" @click="refresh()">Refresh documents</UButton>
        </div>
        <p v-if="listStatus === 'error'" role="alert" class="text-error">
          Documents could not be loaded.
        </p>
        <p v-else-if="listStatus !== 'success'" role="status" class="text-muted">
          Loading documents…
        </p>
        <p v-else-if="!data?.documents.length" class="text-muted">No documents found.</p>
        <ul v-else class="grid gap-3 sm:grid-cols-2">
          <li
            v-for="doc in data.documents"
            :key="doc.id"
            class="min-w-0 rounded-xl border border-default bg-default p-4"
          >
            <NuxtLink
              :to="{ ...listLocation, query: { ...listLocation.query, document: doc.id } }"
              class="font-semibold break-all text-primary underline"
            >
              {{ doc.original_filename ?? 'Fictional document' }}
            </NuxtLink>
            <p v-if="doc.patientName" class="mt-1 text-sm">{{ doc.patientName }}</p>
            <p class="mt-1 text-sm text-muted">
              {{ doc.content_type }} ·
              <NuxtTime :datetime="doc.created_at" date-style="medium" time-style="short" />
            </p>
            <UBadge color="neutral" variant="subtle" class="mt-2">{{
              documentStatusLabel(doc.processing_status, staff)
            }}</UBadge>
          </li>
        </ul>
        <div v-if="page > 1 || data?.hasNextPage" class="flex items-center gap-3">
          <UButton variant="outline" :disabled="page === 1" @click="changePage(-1)"
            >Previous</UButton
          >
          <span class="text-sm text-muted">Page {{ page }}</span>
          <UButton variant="outline" :disabled="!data?.hasNextPage" @click="changePage(1)"
            >Next</UButton
          >
        </div>
      </template>
    </div>
  </main>
</template>
