<script setup lang="ts">
import {
  DOCUMENT_FORMATS,
  DOCUMENT_MAX_BYTES,
  documentUploadHeaderSchema,
} from '~/shared/document.schema'

const props = defineProps<{ clinicId: string }>()
const emit = defineEmits<{ uploaded: [] }>()
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const file = shallowRef<File>()
const uploadKey = ref('')
const busy = ref(false)
const error = ref('')
const message = ref('')

function selectFile(event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  file.value = event.target.files?.[0]
  uploadKey.value = crypto.randomUUID()
  error.value = ''
  message.value = ''
}

async function upload() {
  const selected = file.value
  if (!selected || busy.value) return
  if (selected.size > DOCUMENT_MAX_BYTES || selected.size === 0) {
    error.value = 'Choose a nonempty file of 10 MiB or less.'
    return
  }
  const header = documentUploadHeaderSchema.safeParse({
    filename: selected.name,
    key: uploadKey.value,
    mime: selected.type,
    size: selected.size,
  })
  if (!header.success) {
    error.value = 'Choose a PDF, PNG, JPEG or TXT file with a safe filename.'
    return
  }
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    await $fetch('/api/documents', {
      method: 'POST',
      query: { clinicId: props.clinicId },
      headers: {
        'content-type': header.data.mime,
        'x-document-filename': encodeURIComponent(header.data.filename),
        'idempotency-key': header.data.key,
      },
      body: selected,
    })
    message.value = 'Document uploaded.'
    if (fileInput.value) fileInput.value.value = ''
    file.value = undefined
    emit('uploaded')
  } catch (cause) {
    error.value = documentRequestMessage(cause, 'The upload could not be completed.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="surface space-y-3 p-4 sm:p-5" @submit.prevent="upload">
    <div class="flex items-center gap-3">
      <span class="icon-tile"
        ><UIcon name="i-portal-upload" class="size-5" aria-hidden="true"
      /></span>
      <h2 class="section-title">Upload a synthetic document</h2>
    </div>
    <label for="document-file" class="block text-sm font-medium">Choose a file</label>
    <input
      id="document-file"
      ref="fileInput"
      type="file"
      :accept="Object.keys(DOCUMENT_FORMATS).join(',') + ',.pdf,.png,.jpg,.jpeg,.txt'"
      aria-describedby="document-upload-help"
      class="block w-full rounded-xl border border-dashed border-teal-600 bg-teal-50 px-3 py-4 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold file:text-clinic-dark"
      :disabled="busy"
      required
      @change="selectFile"
    />
    <p id="document-upload-help" class="text-sm text-muted">
      PDF, PNG, JPEG or TXT. Up to 10 MiB per file. Use fictional files only.
    </p>
    <UButton type="submit" :disabled="busy || !file" :aria-busy="busy">
      {{ busy ? 'Uploading…' : 'Upload document' }}
    </UButton>
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    <p v-if="message" role="status" class="text-sm text-success">{{ message }}</p>
  </form>
</template>
