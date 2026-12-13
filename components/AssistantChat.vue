<script setup lang="ts">
import { MAX_ASSISTANT_QUESTION, type AssistantReply } from '~/shared/assistant.schema'
import { documentRequestMessage } from '~/utils/document-request-message'
import { clinicQuerySchema } from '~/shared/appointment.schema'

const props = defineProps<{ clinicId: string; clinicName: string }>()
const suggested = [
  'What are the clinic’s opening hours?',
  'How do I book an appointment?',
  'How can I reschedule?',
  'What documents should I bring?',
  'How do I complete intake?',
]
const message = ref('')
const turns = ref<{ question: string; reply: AssistantReply }[]>([])
const pending = ref(false)
const interactive = ref(false)
onMounted(() => {
  interactive.value = true
})
const error = ref('')
const assistance = useAuthForm()
const assistanceRequested = ref(false)

async function requestAssistance() {
  await assistance.submit(clinicQuerySchema, { clinicId: props.clinicId }, async (body) => {
    await $fetch('/api/assistant/assistance', { method: 'POST', body })
    assistanceRequested.value = true
  })
}
const input = useTemplateRef('questionInput')
let request: AbortController | undefined

async function ask(question: string) {
  const trimmed = question.trim()
  if (pending.value || !trimmed || trimmed.length > MAX_ASSISTANT_QUESTION) return
  request = new AbortController()
  const current = request
  pending.value = true
  error.value = ''
  message.value = trimmed
  try {
    const reply = await $fetch<AssistantReply>('/api/assistant/chat', {
      method: 'POST',
      signal: current.signal,
      retry: 0,
      body: {
        clinicId: props.clinicId,
        message: trimmed,
        previousQuestion: turns.value.at(-1)?.question,
      },
    })
    if (current.signal.aborted) return
    turns.value = [...turns.value, { question: trimmed, reply }].slice(-8)
    message.value = ''
  } catch (failure) {
    if (!current.signal.aborted)
      error.value = documentRequestMessage(failure, 'The assistant is temporarily unavailable.')
  } finally {
    if (request === current) {
      pending.value = false
      await nextTick()
      input.value?.focus()
    }
  }
}

function reset() {
  request?.abort()
  request = undefined
  turns.value = []
  message.value = ''
  error.value = ''
  pending.value = false
  input.value?.focus()
}
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <main class="min-h-screen bg-elevated px-4 py-8">
    <div class="mx-auto max-w-3xl space-y-5">
      <NuxtLink
        :to="{ path: '/patient/dashboard', query: { clinic: clinicId } }"
        class="text-sm text-primary underline"
      >
        Patient portal
      </NuxtLink>
      <header class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-sm text-primary">{{ clinicName }}</p>
          <h1 class="text-3xl font-semibold">Clinic assistant</h1>
        </div>
        <UButton color="neutral" variant="outline" @click="reset">New conversation</UButton>
      </header>
      <p class="text-sm text-muted">
        Fictional demo. Ask about clinic policies only. Use synthetic information and do not use
        this assistant for clinical care.
      </p>
      <div>
        <UButton
          variant="outline"
          :disabled="assistanceRequested"
          :loading="assistance.pending.value"
          @click="requestAssistance"
          >Request clinic assistance</UButton
        >
        <p v-if="assistanceRequested" role="status" class="mt-2 text-sm text-primary">
          Your request was added to the clinic work queue.
        </p>
        <p v-if="assistance.error.value" role="alert" class="mt-2 text-sm text-error">
          {{ assistance.error.value }}
        </p>
      </div>
      <div v-if="turns.length === 0" class="flex flex-wrap gap-2" aria-label="Suggested questions">
        <UButton
          v-for="question in suggested"
          :key="question"
          variant="soft"
          :disabled="pending || !interactive"
          @click="ask(question)"
        >
          {{ question }}
        </UButton>
      </div>

      <ol
        v-if="turns.length"
        class="space-y-4"
        aria-label="Conversation"
        aria-live="polite"
        aria-relevant="additions"
      >
        <li
          v-for="(turn, index) in turns"
          :key="index + ':' + turn.question"
          class="space-y-2 break-words"
        >
          <p class="ml-auto w-fit max-w-[90%] rounded-xl bg-primary/10 px-4 py-3">
            <strong>You:</strong> {{ turn.question }}
          </p>
          <article class="rounded-xl border border-default bg-default p-4">
            <h2 class="mb-2 text-sm font-semibold">Clinic assistant</h2>
            <p>{{ turn.reply.answer }}</p>
            <ul v-if="turn.reply.sources.length" aria-label="Sources" class="mt-3 space-y-2">
              <li v-for="source in turn.reply.sources" :key="source.id">
                <details class="rounded border border-default p-2">
                  <summary class="cursor-pointer text-sm font-medium">{{ source.title }}</summary>
                  <p v-if="source.heading" class="mt-2 text-sm font-medium">{{ source.heading }}</p>
                  <blockquote class="mt-2 text-sm">{{ source.excerpt }}</blockquote>
                  <NuxtLink
                    :to="{
                      path: '/patient/assistant/sources/' + source.id,
                      query: { clinic: clinicId, version: source.version },
                    }"
                    class="mt-2 inline-block text-sm text-primary underline"
                  >
                    Inspect source (version {{ source.version }})
                  </NuxtLink>
                </details>
              </li>
            </ul>
          </article>
        </li>
      </ol>
      <p v-if="pending" role="status" class="text-sm text-muted">Searching published policies…</p>
      <p v-if="error" role="alert" class="text-sm text-error">
        {{ error }} You can resend your question.
      </p>
      <form
        class="space-y-2 rounded-xl border border-default bg-default p-4"
        @submit.prevent="ask(message)"
      >
        <label for="assistant-question" class="font-medium">Your question</label>
        <textarea
          id="assistant-question"
          ref="questionInput"
          v-model="message"
          rows="3"
          required
          :maxlength="MAX_ASSISTANT_QUESTION"
          :readonly="pending || !interactive"
          class="block w-full rounded-md border border-default bg-default p-2"
        ></textarea>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-muted"
            >{{ message.length }} / {{ MAX_ASSISTANT_QUESTION }}</span
          >
          <UButton type="submit" :loading="pending" :disabled="!interactive || !message.trim()"
            >Send question</UButton
          >
        </div>
      </form>
    </div>
  </main>
</template>
