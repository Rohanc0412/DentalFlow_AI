<script setup lang="ts">
import { documentStatusLabel, type DocumentDetail } from '~/shared/document'

const props = defineProps<{ documentId: string; clinicId: string; staff: boolean }>()
const emit = defineEmits<{ removed: [] }>()
const query = computed(() => ({ clinicId: props.clinicId }))
const endpoint = computed(() => `/api/documents/${props.documentId}` as const)
const { data: doc, status, refresh } = useFetch<DocumentDetail>(endpoint, { query, server: false })
const link = ref('')
const preview = ref('')
const linkSeconds = ref(0)
const busy = ref(false)
const confirmDelete = ref(false)
const error = ref('')
const message = ref('')
const removed = ref(false)
function toggleDeletion() {
  confirmDelete.value = !confirmDelete.value
}
let downloadTimer: ReturnType<typeof setTimeout> | undefined
let previewTimer: ReturnType<typeof setTimeout> | undefined

onUnmounted(() => {
  clearTimeout(downloadTimer)
  clearTimeout(previewTimer)
})

const failureLabels: Record<string, string> = {
  temporary: 'The mock worker reported a temporary processing failure.',
  permanent: 'The mock worker reported a permanent failure or the original was missing.',
  lease_expired: 'The worker lease expired on the final attempt.',
  unsupported_document: 'The document type is unsupported.',
  document_limit: 'The document exceeds processing limits.',
  unreadable_document: 'The original is missing or unreadable.',
  budget_limit: 'The processing limit for this job or clinic has been reached.',
  storage_unavailable: 'Private storage is temporarily unavailable.',
  configuration: 'The extraction provider needs configuration.',
  timeout: 'The extraction provider timed out.',
  transient: 'The extraction provider is temporarily unavailable.',
  provider: 'The extraction provider could not process the request.',
  invalid_output: 'The extraction provider returned an invalid result.',
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    await action()
  } catch (cause) {
    error.value = documentRequestMessage(cause, 'The document action could not be completed.')
  } finally {
    busy.value = false
  }
}

function prepareLink(disposition: 'inline' | 'attachment') {
  return run(async () => {
    const result = await $fetch<{ url: string; expiresIn: number }>(`${endpoint.value}/download`, {
      query: { ...query.value, disposition },
    })
    if (disposition === 'inline') {
      preview.value = result.url
      clearTimeout(previewTimer)
      previewTimer = setTimeout(() => {
        preview.value = ''
      }, result.expiresIn * 1000)
    } else {
      link.value = result.url
      linkSeconds.value = result.expiresIn
      clearTimeout(downloadTimer)
      downloadTimer = setTimeout(() => {
        link.value = ''
      }, result.expiresIn * 1000)
    }
  })
}

function openSignedLink(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

function retry() {
  return run(async () => {
    await $fetch(`${endpoint.value}/retry`, { method: 'POST', body: query.value })
    await refresh()
    message.value = 'Processing retry queued.'
  })
}

function remove() {
  return run(async () => {
    const result = await $fetch<{ removed: boolean }>(endpoint.value, {
      method: 'DELETE',
      query: query.value,
    })
    removed.value = true
    message.value = result.removed
      ? 'Document deleted.'
      : 'Document hidden. Storage removal will be retried.'
    emit('removed')
  })
}
</script>

<template>
  <p v-if="removed" role="status">{{ message }}</p>
  <p v-else-if="status === 'error'" role="alert" class="text-error">The document is unavailable.</p>
  <p v-else-if="!doc" role="status" class="text-muted">Loading document…</p>
  <article v-else class="space-y-4 surface p-5">
    <header class="space-y-2">
      <h2 class="section-title break-words">
        {{ doc.original_filename ?? 'Fictional document' }}
      </h2>
      <p v-if="doc.patientName">{{ doc.patientName }}</p>
      <p class="text-sm text-muted">
        {{ doc.content_type }}
        <template v-if="doc.size_bytes"> · {{ doc.size_bytes.toLocaleString() }} bytes</template>
        · <NuxtTime :datetime="doc.created_at" date-style="medium" time-style="short" />
      </p>
      <UBadge color="neutral" variant="subtle">{{
        documentStatusLabel(doc.processing_status, staff)
      }}</UBadge>
      <p v-if="!staff && doc.processing_status === 'failed'" class="text-sm text-muted">
        This document could not be accepted. Contact the clinic about next steps.
      </p>
    </header>
    <div class="flex flex-wrap gap-2">
      <UButton variant="outline" :disabled="busy" @click="prepareLink('attachment')"
        >Prepare download</UButton
      >
      <UButton color="neutral" variant="outline" :disabled="busy" @click="refresh()"
        >Refresh status</UButton
      >
      <UButton v-if="doc.job?.can_retry" variant="outline" :disabled="busy" @click="retry"
        >Retry processing</UButton
      >
      <UButton
        v-if="doc.job?.can_delete && !confirmDelete"
        color="error"
        variant="outline"
        :disabled="busy"
        @click="toggleDeletion"
      >
        Delete document
      </UButton>
    </div>
    <div v-if="confirmDelete" class="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3">
      <p>Delete this fictional document and its processing job?</p>
      <div class="flex flex-wrap gap-2">
        <UButton color="error" :disabled="busy" @click="remove">Confirm deletion</UButton>
        <UButton color="neutral" variant="outline" :disabled="busy" @click="toggleDeletion"
          >Cancel deletion</UButton
        >
      </div>
    </div>
    <div v-if="link" class="space-y-1">
      <UButton variant="link" class="px-0" @click="openSignedLink(link)">Download original</UButton>
      <p class="text-sm text-muted">
        Anyone with this link can use it for up to {{ linkSeconds }} seconds.
      </p>
    </div>
    <p v-if="busy" role="status" class="text-sm text-muted">Working…</p>
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    <p v-if="message" role="status" class="text-sm text-success">{{ message }}</p>
    <div v-if="staff" class="grid gap-4 md:grid-cols-2">
      <section class="min-w-0 space-y-3 rounded-xl border border-default bg-elevated p-3 sm:p-4">
        <h3 class="font-semibold">Original document</h3>
        <UButton variant="outline" :disabled="busy" @click="prepareLink('inline')">
          {{ preview ? 'Refresh preview' : 'Load preview' }}
        </UButton>
        <img
          v-if="preview && doc.content_type.startsWith('image/')"
          :src="preview"
          alt="Original synthetic document"
          referrerpolicy="no-referrer"
          class="max-h-96 max-w-full"
        />
        <iframe
          v-else-if="preview"
          :src="preview"
          title="Original synthetic document preview"
          sandbox=""
          referrerpolicy="no-referrer"
          class="h-64 w-full rounded border border-default"
        ></iframe>
        <UButton v-if="preview" variant="link" class="block px-0" @click="openSignedLink(preview)"
          >Open original in a new tab</UButton
        >
      </section>
      <section class="min-w-0 space-y-3 rounded-xl border border-default bg-elevated p-3 sm:p-4">
        <h3 class="font-semibold">Extraction preview</h3>
        <p v-if="doc.job?.status !== 'succeeded'" class="text-sm text-muted">
          Extraction will appear after processing succeeds.
        </p>
        <template v-if="doc.job">
          <p class="text-sm">Job status: {{ doc.job.status }} · Attempts: {{ doc.job.attempts }}</p>
          <p v-if="doc.job.failure_code" class="text-sm text-error">
            {{ failureLabels[doc.job.failure_code] }}
          </p>
          <p v-if="doc.job.status === 'pending' && doc.job.attempts > 0" class="text-sm">
            Next attempt
            <NuxtTime :datetime="doc.job.next_attempt_at" date-style="medium" time-style="short" />
          </p>
        </template>
        <ExtractionReviewPanel
          v-if="doc.job?.status === 'succeeded'"
          :document-id="documentId"
          :clinic-id="clinicId"
          @reviewed="refresh()"
        />
      </section>
    </div>
  </article>
</template>
