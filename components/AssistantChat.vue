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
  <main class="px-4 py-6 sm:py-9">
    <div class="mx-auto max-w-3xl space-y-5">
      <NuxtLink
        :to="{ path: '/patient/dashboard', query: { clinic: clinicId } }"
        class="text-sm text-primary underline"
      >
        Patient portal
      </NuxtLink>
      <header class="surface flex flex-wrap items-start justify-between gap-3 p-4 sm:p-6">
        <div>
          <p class="text-sm text-primary">{{ clinicName }}</p>
          <h1 class="page-title mt-1">Clinic assistant</h1>
        </div>
        <UButton color="neutral" variant="outline" @click="reset">New conversation</UButton>
      </header>
      <p class="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-muted">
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
      <section
        v-if="turns.length === 0"
        aria-label="Suggested questions"
        class="surface p-4 sm:p-6"
      >
        <h2 class="section-title mb-3">Suggested questions</h2>
        <div class="flex flex-wrap gap-2">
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
      </section>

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
          <p
            class="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-clinic-dark px-4 py-3 text-white"
          >
            <strong>You:</strong> {{ turn.question }}
          </p>
          <article class="surface rounded-bl-sm p-4 sm:p-5">
            <h2 class="mb-2 flex items-center gap-2 text-sm font-bold text-clinic-dark">
              <UIcon name="i-portal-message" class="size-4" aria-hidden="true" />
              Clinic assistant
            </h2>
            <p>{{ turn.reply.answer }}</p>
            <ul v-if="turn.reply.sources.length" aria-label="Sources" class="mt-3 space-y-2">
              <li v-for="source in turn.reply.sources" :key="source.id">
                <details class="rounded-lg border border-default bg-elevated px-3 py-2">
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
      <p
        v-if="pending"
        role="status"
        class="surface flex items-center gap-2 px-4 py-2.5 text-sm text-muted"
      >
        <UIcon
          name="i-portal-loading"
          class="size-4 text-primary motion-safe:animate-spin"
          aria-hidden="true"
        />
        Searching published policies…
      </p>
      <p v-if="error" role="alert" class="text-sm text-error">
        {{ error }} You can resend your question.
      </p>
      <form class="surface space-y-2 p-4 sm:p-5" @submit.prevent="ask(message)">
        <label for="assistant-question" class="font-medium">Your question</label>
        <textarea
          id="assistant-question"
          ref="questionInput"
          v-model="message"
          rows="3"
          required
          :maxlength="MAX_ASSISTANT_QUESTION"
          :readonly="pending || !interactive"
          class="block w-full rounded-lg border border-default bg-clinic-canvas p-3"
        ></textarea>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-muted"
            >{{ message.length }} / {{ MAX_ASSISTANT_QUESTION }}</span
          >
          <UButton
            type="submit"
            :loading="pending"
            :disabled="!interactive || !message.trim()"
            trailing-icon="i-portal-arrow"
            >Send question</UButton
          >
        </div>
      </form>
    </div>
  </main>
</template>
