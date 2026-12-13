<script setup lang="ts">
import { knowledgeDocumentFields } from '~/shared/assistant.schema'
import { documentRequestMessage } from '~/utils/document-request-message'
import type { Database } from '~/types/database.types'

type Document = Pick<
  Database['public']['Tables']['knowledge_documents']['Row'],
  | 'id'
  | 'title'
  | 'category'
  | 'content'
  | 'version'
  | 'updated_at'
  | 'published'
  | 'archived'
  | 'ingestion_status'
  | 'chunk_count'
>
type Action = 'ingest' | 'publish' | 'unpublish' | 'archive'

const props = defineProps<{ clinicId: string; clinicName: string; role: 'staff' | 'admin' }>()
const request = useRequestFetch()
const {
  data: documents,
  status,
  refresh,
} = await useAsyncData('knowledge:' + props.clinicId, () =>
  request<Document[]>('/api/knowledge/documents', { query: { clinicId: props.clinicId } }),
)
const editor = ref({ title: '', category: '', content: '' })
const selectedId = ref('')
const selected = computed(() => documents.value?.find(({ id }) => id === selectedId.value))
const busy = ref(false)
const interactive = ref(false)
onMounted(() => {
  interactive.value = true
})
const message = ref('')
const error = ref('')
const edited = computed(() => {
  const entry = selected.value
  return (
    !!entry &&
    (entry.title !== editor.value.title ||
      entry.category !== editor.value.category ||
      entry.content !== editor.value.content)
  )
})

function select(entry?: Document) {
  selectedId.value = entry?.id ?? ''
  editor.value = {
    title: entry?.title ?? '',
    category: entry?.category ?? '',
    content: entry?.content ?? '',
  }
  error.value = ''
  message.value = ''
}

async function loadText(event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!/\.(txt|md)$/i.test(file.name) || file.size < 1 || file.size > 48_000) {
    error.value = 'Choose a plain UTF-8 .txt or .md file up to 48 KB.'
    return
  }
  try {
    const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    const parsed = knowledgeDocumentFields.shape.content.safeParse(content)
    if (!parsed.success) throw new Error('Invalid content')
    editor.value.content = parsed.data
    if (!editor.value.title)
      editor.value.title = file.name.replace(/\.(txt|md)$/i, '').slice(0, 150)
    error.value = ''
  } catch {
    error.value = 'The upload must contain up to 12,000 characters of valid plain UTF-8 text.'
  }
}

async function update(task: () => Promise<{ id: string }>, success: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const result = await task()
    await refresh()
    select(documents.value?.find(({ id }) => id === result.id))
    message.value = success
  } catch (failure) {
    error.value = documentRequestMessage(failure, 'The knowledge document could not be updated.')
    await refresh()
  } finally {
    busy.value = false
  }
}

async function save() {
  const parsed = knowledgeDocumentFields.safeParse(editor.value)
  if (!parsed.success) {
    error.value = 'Enter a title, category and plain policy text within the displayed limits.'
    return
  }
  const entry = selected.value
  const body = { ...parsed.data, clinicId: props.clinicId }
  await update(
    () =>
      entry
        ? $fetch<{ id: string }>('/api/knowledge/documents/' + entry.id, {
            method: 'PATCH',
            retry: 0,
            body: { ...body, version: entry.version },
          })
        : $fetch<{ id: string }>('/api/knowledge/documents', { method: 'POST', retry: 0, body }),
    entry ? 'Changes saved.' : 'Draft created.',
  )
}

const actionMessages = {
  ingest: 'Ingestion complete.',
  publish: 'Policy published.',
  unpublish: 'Policy unpublished.',
  archive: 'Policy archived.',
}
async function apply(action: Action) {
  const entry = selected.value
  if (!entry || edited.value) return
  await update(
    () =>
      $fetch<{ id: string }>('/api/knowledge/documents/' + entry.id + '/action', {
        method: 'POST',
        retry: 0,
        body: { clinicId: props.clinicId, version: entry.version, action },
      }),
    actionMessages[action],
  )
}
</script>

<template>
  <main class="min-h-screen bg-elevated px-4 py-8">
    <div class="mx-auto max-w-6xl space-y-5">
      <NuxtLink
        :to="{ path: '/' + role + '/dashboard', query: { clinic: clinicId } }"
        class="text-sm text-primary underline"
      >
        Clinic portal
      </NuxtLink>
      <header class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-sm text-primary">{{ clinicName }}</p>
          <h1 class="text-3xl font-semibold">Clinic knowledge</h1>
        </div>
        <UButton :disabled="busy || !interactive" @click="select()">New document</UButton>
      </header>
      <p class="text-sm text-muted">
        Fictional demo. Add approved administrative policies using synthetic content only. Keep
        patient files out of this workspace.
      </p>
      <p v-if="status === 'pending'" role="status">Loading documents…</p>
      <div v-else-if="status === 'error'" class="flex items-center gap-3">
        <p role="alert">Documents could not be loaded.</p>
        <UButton variant="outline" @click="refresh()">Retry</UButton>
      </div>
      <div class="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <section class="min-w-0 rounded-xl border border-default bg-default p-4">
          <h2 class="mb-3 font-semibold">Policy documents</h2>
          <p v-if="!documents?.length && status === 'success'" class="text-sm text-muted">
            No documents yet.
          </p>
          <ul class="divide-y divide-default">
            <li v-for="entry in documents" :key="entry.id" class="py-2">
              <button
                type="button"
                :disabled="busy"
                :aria-pressed="selectedId === entry.id"
                class="w-full break-words rounded px-2 py-2 text-left hover:bg-elevated aria-pressed:bg-primary/10"
                @click="select(entry)"
              >
                <span class="block font-medium">{{ entry.title }}</span>
                <span class="block text-sm text-muted">
                  {{ entry.category }} ·
                  {{ entry.archived ? 'Archived' : entry.published ? 'Published' : 'Draft' }} ·
                  {{ entry.ingestion_status }} · v{{ entry.version }} ·
                  {{ entry.chunk_count }} chunks
                </span>
                <time class="text-xs text-muted" :datetime="entry.updated_at">{{
                  entry.updated_at.slice(0, 10)
                }}</time>
              </button>
            </li>
          </ul>
        </section>
        <section class="min-w-0 space-y-4 rounded-xl border border-default bg-default p-4">
          <h2 class="font-semibold">{{ selected ? 'Policy editor' : 'New policy' }}</h2>
          <p v-if="selected?.published" class="text-sm text-muted">
            Saving changes withdraws this version until the new version is ingested and published.
          </p>
          <p v-if="selected?.ingestion_status === 'failed'" class="text-sm text-error">
            Ingestion failed. Check the policy text and retry.
          </p>
          <form class="space-y-3" @submit.prevent="save">
            <fieldset class="space-y-3" :disabled="busy || !interactive || selected?.archived">
              <label class="block text-sm font-medium"
                >Title
                <input
                  v-model="editor.title"
                  required
                  maxlength="150"
                  class="mt-1 block w-full rounded border border-default bg-default p-2"
                />
              </label>
              <label class="block text-sm font-medium"
                >Category
                <input
                  v-model="editor.category"
                  required
                  maxlength="60"
                  class="mt-1 block w-full rounded border border-default bg-default p-2"
                />
              </label>
              <label class="block text-sm font-medium"
                >Upload text (.txt or .md)
                <input
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  class="mt-1 block max-w-full text-sm"
                  @change="loadText"
                />
              </label>
              <label class="block text-sm font-medium"
                >Policy text
                <textarea
                  v-model="editor.content"
                  required
                  maxlength="12000"
                  rows="9"
                  class="mt-1 block w-full rounded border border-default bg-default p-2"
                ></textarea>
              </label>
              <UButton type="submit" :disabled="Boolean(selected && !edited)">
                {{ selected ? 'Save changes' : 'Create draft' }}
              </UButton>
            </fieldset>
          </form>
          <div v-if="selected && !selected.archived" class="flex flex-wrap gap-2">
            <UButton variant="outline" :disabled="busy || edited" @click="apply('ingest')">
              {{ selected.ingestion_status === 'failed' ? 'Retry ingestion' : 'Ingest policy' }}
            </UButton>
            <UButton
              v-if="selected.published"
              variant="outline"
              :disabled="busy || edited"
              @click="apply('unpublish')"
              >Unpublish</UButton
            >
            <UButton
              v-else
              :disabled="busy || edited || selected.ingestion_status !== 'ready'"
              @click="apply('publish')"
              >Publish policy</UButton
            >
            <UButton
              color="neutral"
              variant="outline"
              :disabled="busy || edited"
              @click="apply('archive')"
              >Archive</UButton
            >
          </div>
          <p v-if="busy" role="status" class="text-sm text-muted">Updating policy…</p>
          <p v-if="message" role="status" class="text-sm text-success">{{ message }}</p>
          <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
        </section>
      </div>
    </div>
  </main>
</template>
