<script setup lang="ts">
import {
  extractionFieldLabels,
  extractionFieldSchema,
  intakeExtractionSchema,
  reviewExtractionSchema,
  verifiedFieldsSchema,
} from '../supabase/functions/_shared/intake-extraction.schema'
import type { z } from 'zod'
import type { getDocumentExtraction } from '../server/services/extraction-review.service'

const props = defineProps<{ clinicId: string; documentId: string }>()
const emit = defineEmits<{ reviewed: [] }>()
const endpoint = computed(() => '/api/documents/' + props.documentId + '/extraction')
const { data, error, status, refresh } = useFetch<
  Awaited<ReturnType<typeof getDocumentExtraction>>
>(endpoint, {
  query: computed(() => ({ clinicId: props.clinicId })),
  server: false,
})
const result = computed(
  () => intakeExtractionSchema.safeParse(data.value?.extraction.original_result).data,
)
const singleFields = ['patientName', 'dateOfBirth', 'phone', 'email', 'reasonForVisit'] as const
const listFields = ['allergies', 'medications'] as const
const fields = reactive({
  patientName: '',
  dateOfBirth: '',
  phone: '',
  email: '',
  reasonForVisit: '',
  allergies: '',
  medications: '',
  emergencyName: '',
  emergencyPhone: '',
})
const notes = ref('')
const pending = ref(false)
const message = ref('')
const issue = ref('')
type Decision = z.output<typeof reviewExtractionSchema>['decision']
const confirmation = ref<Decision>()
function confirm(decision?: Decision) {
  confirmation.value = decision
}
const decisions: Record<Decision, string> = {
  save: 'Save corrections',
  approve: 'Approve extraction',
  request_changes: 'Request clarification',
  reject: 'Reject extraction',
}
const editable = computed(() => {
  const value = data.value?.extraction
  return Boolean(value && value.review_status !== 'approved' && value.review_status !== 'rejected')
})

watch(data, (value) => {
  if (!value) return
  const correction = verifiedFieldsSchema.safeParse(value.extraction.verified_correction)
  const source = correction.data ?? result.value
  if (!source) return
  for (const key of singleFields) fields[key] = source[key] ?? ''
  for (const key of listFields) fields[key] = source[key]?.join('\n') ?? ''
  fields.emergencyName = source.emergencyContact?.name ?? ''
  fields.emergencyPhone = source.emergencyContact?.phone ?? ''
})

const labels = {
  review_required: 'Awaiting staff review',
  changes_requested: 'Clarification requested',
  approved: 'Approved',
  rejected: 'Rejected',
}
const missing = computed(() =>
  result.value
    ? extractionFieldSchema.options.filter((field) => result.value?.[field] === null)
    : [],
)
const absent = (value: string) => value.trim() || null
const asList = (value: string) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

function originalValue(key: keyof typeof extractionFieldLabels): string {
  const value = result.value?.[key]
  if (!value) return 'Missing'
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'object') return [value.name, value.phone].filter(Boolean).join(', ')
  return value
}

async function save(decision: Decision) {
  if (!data.value || pending.value) return
  message.value = ''
  issue.value = ''
  const emergencyName = absent(fields.emergencyName)
  const emergencyPhone = absent(fields.emergencyPhone)
  const request = reviewExtractionSchema.safeParse({
    clinicId: props.clinicId,
    revision: data.value.extraction.revision,
    decision,
    notes: notes.value,
    correction: {
      ...Object.fromEntries(singleFields.map((key) => [key, absent(fields[key])])),
      ...Object.fromEntries(
        listFields.map((key) => [key, asList(fields[key]).length ? asList(fields[key]) : null]),
      ),
      emergencyContact:
        emergencyName || emergencyPhone ? { name: emergencyName, phone: emergencyPhone } : null,
    },
  })
  if (!request.success) {
    const first = request.error.issues[0]
    const field = extractionFieldSchema.safeParse(first?.path[1])
    issue.value = field.success
      ? 'Check ' + extractionFieldLabels[field.data].toLowerCase() + '.'
      : (first?.message ?? 'Check the review fields.')
    confirmation.value = undefined
    return
  }
  pending.value = true
  try {
    await $fetch(endpoint.value, { method: 'POST', body: request.data })
    confirmation.value = undefined
    notes.value = ''
    await refresh()
    emit('reviewed')
    message.value = 'Review saved.'
  } catch (cause) {
    issue.value = documentRequestMessage(cause, 'The review could not be saved.')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <p v-if="status === 'pending'" role="status">Loading extraction…</p>
  <template v-else-if="error">
    <p v-if="error.statusCode === 404" class="text-sm text-muted">
      Mock processing completed without an extraction record.
    </p>
    <p v-else role="alert" class="text-sm text-error">The extraction could not be loaded.</p>
    <UButton variant="outline" @click="refresh()">Refresh extraction</UButton>
  </template>
  <template v-else-if="data && result">
    <div class="space-y-2 rounded-xl border border-default bg-default p-3 break-words">
      <UBadge variant="subtle">{{ labels[data.extraction.review_status] }}</UBadge>
      <p class="text-sm text-muted">
        {{ data.extraction.provider === 'mock' ? 'Deterministic mock' : data.extraction.provider }}
        · {{ data.extraction.model
        }}<template v-if="data.extraction.used_fallback"> · Fallback</template>
      </p>
      <p><strong>Administrative summary</strong> {{ result.administrativeSummary }}</p>
      <p v-if="missing.length" class="text-sm">
        <strong>Missing</strong>
        {{ missing.map((field) => extractionFieldLabels[field]).join(', ') }}
      </p>
      <p v-if="result.ambiguousFields.length" class="text-sm">
        <strong>Ambiguous</strong>
        {{ result.ambiguousFields.map((field) => extractionFieldLabels[field]).join(', ') }}
      </p>
      <details class="rounded-lg bg-elevated p-2.5">
        <summary class="cursor-pointer font-semibold text-primary">
          Original extraction and evidence
        </summary>
        <dl class="mt-2 space-y-2 text-sm">
          <div v-for="key in extractionFieldSchema.options" :key="key">
            <dt class="font-medium">{{ extractionFieldLabels[key] }}</dt>
            <dd>{{ originalValue(key) }}</dd>
            <dd
              v-for="item in result.evidence.filter(({ field }) => field === key)"
              :key="item.quote + item.page"
              class="text-muted"
            >
              <q>{{ item.quote }}</q><template v-if="item.page"> (page {{ item.page }})</template>
            </dd>
          </div>
        </dl>
      </details>
    </div>

    <fieldset
      :disabled="!editable || pending"
      class="min-w-0 space-y-3 rounded-xl border border-default bg-default p-3"
    >
      <legend class="font-semibold">
        {{ editable ? 'Verified fields' : 'Saved review fields' }}
      </legend>
      <div v-for="key in singleFields" :key="key">
        <label :for="'verify-' + key" class="block text-sm font-medium">{{
          extractionFieldLabels[key]
        }}</label>
        <UInput
          :id="'verify-' + key"
          v-model="fields[key]"
          class="w-full"
          :maxlength="400"
          :type="
            key === 'dateOfBirth'
              ? 'date'
              : key === 'email'
                ? 'email'
                : key === 'phone'
                  ? 'tel'
                  : 'text'
          "
        />
      </div>
      <div v-for="key in listFields" :key="key">
        <label :for="'verify-' + key" class="block text-sm font-medium">{{
          extractionFieldLabels[key]
        }}</label>
        <UTextarea
          :id="'verify-' + key"
          v-model="fields[key]"
          class="w-full"
          :rows="2"
          :maxlength="8019"
          aria-describedby="review-list-format"
        />
      </div>
      <p id="review-list-format" class="text-sm text-muted">Enter one item per line.</p>
      <div>
        <label for="verify-emergency-name" class="block text-sm font-medium"
          >Emergency contact name</label
        >
        <UInput
          id="verify-emergency-name"
          v-model="fields.emergencyName"
          class="w-full"
          maxlength="400"
        />
      </div>
      <div>
        <label for="verify-emergency-phone" class="block text-sm font-medium"
          >Emergency contact phone</label
        >
        <UInput
          id="verify-emergency-phone"
          v-model="fields.emergencyPhone"
          type="tel"
          class="w-full"
          maxlength="24"
        />
      </div>
      <div v-if="editable">
        <label for="extraction-review-notes" class="block text-sm font-medium">Review notes</label>
        <UTextarea
          id="extraction-review-notes"
          v-model="notes"
          class="w-full"
          maxlength="1000"
          aria-describedby="review-note-rules"
        />
        <p id="review-note-rules" class="text-sm text-muted">
          Required to request clarification or reject.
        </p>
      </div>
    </fieldset>

    <div v-if="editable && !confirmation" class="flex flex-wrap gap-2">
      <UButton variant="outline" :disabled="pending" @click="save('save')">{{
        decisions.save
      }}</UButton>
      <UButton :disabled="pending" @click="confirm('approve')">{{ decisions.approve }}</UButton>
      <UButton variant="outline" :disabled="pending" @click="confirm('request_changes')">{{
        decisions.request_changes
      }}</UButton>
      <UButton color="error" variant="outline" :disabled="pending" @click="confirm('reject')">{{
        decisions.reject
      }}</UButton>
    </div>
    <div
      v-if="confirmation"
      role="group"
      aria-labelledby="review-confirmation"
      class="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-3"
    >
      <p id="review-confirmation">{{ decisions[confirmation] }} for this fictional document?</p>
      <div class="flex flex-wrap gap-2">
        <UButton :disabled="pending" @click="save(confirmation)">Confirm review decision</UButton>
        <UButton variant="outline" :disabled="pending" @click="confirm()">Cancel</UButton>
      </div>
    </div>
    <p v-if="pending" role="status">Saving review…</p>
    <p v-if="issue" role="alert" class="break-words text-sm text-error">{{ issue }}</p>
    <p v-if="message" role="status" class="text-sm text-success">{{ message }}</p>
    <details v-if="data.history.length">
      <summary class="cursor-pointer font-medium">Review history</summary>
      <ul class="space-y-2">
        <li v-for="event in data.history" :key="event.revision" class="break-all text-sm">
          {{ decisions[event.decision as Decision] }} ·
          <NuxtTime :datetime="event.created_at" date-style="medium" time-style="short" />
          <p class="text-muted">Reviewer {{ event.reviewer_id }}</p>
          <p v-if="event.notes">{{ event.notes }}</p>
        </li>
      </ul>
    </details>
  </template>
  <p v-else-if="data" role="alert" class="text-sm text-error">
    This extraction cannot be displayed.
  </p>
</template>
