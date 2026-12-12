<script setup lang="ts">
import { availabilityChangeSchema } from '~/shared/appointment.schema'
import type { AvailabilityWindow, SchedulingProvider } from '~/shared/appointment'
import { clinicLocalTime, clinicTimeCandidates, formatClinicTime } from '~/shared/clinic-time'

const props = defineProps<{ clinicId: string; timezone: string }>()
const providerId = ref('')
const currentWindow = ref<string>()
const page = ref(1)
const times = reactive({
  start: { text: '', offsetChoice: '' },
  end: { text: '', offsetChoice: '' },
})
const labels = { start: 'Window starts', end: 'Window ends' }
const choices = computed(() => ({
  start: clinicTimeCandidates(times.start.text, props.timezone),
  end: clinicTimeCandidates(times.end.text, props.timezone),
}))
const notice = ref('')
const { pending, error, submit } = useAuthForm()
const providers = useFetch<SchedulingProvider[]>('/api/providers', {
  query: { clinicId: props.clinicId },
  server: false,
})
const windows = useFetch<{ windows: AvailabilityWindow[]; hasNextPage: boolean }>(
  '/api/providers/availability',
  {
    query: computed(() => ({
      clinicId: props.clinicId,
      providerId: providerId.value,
      page: page.value,
    })),
    server: false,
    immediate: false,
    watch: false,
  },
)

watch(providerId, () => {
  page.value = 1
  notice.value = ''
  windows.clear()
  edit()
})
watch([providerId, page], async () => {
  if (providerId.value) await windows.refresh()
})

function edit(window?: AvailabilityWindow) {
  error.value = ''
  currentWindow.value = window?.id
  const setTime = (field: 'start' | 'end', instant?: string) => {
    times[field].text = instant ? clinicLocalTime(instant, props.timezone) : ''
    times[field].offsetChoice = instant ? new Date(instant).toISOString() : ''
  }
  setTime('start', window?.startsAt)
  setTime('end', window?.endsAt)
}

function changeTime(field: 'start' | 'end', event: Event) {
  if (event.target instanceof HTMLInputElement) {
    times[field].text = event.target.value
    times[field].offsetChoice = ''
  }
}

async function save(action: 'create' | 'update' | 'delete', windowId?: string) {
  if (action === 'delete' && !window.confirm('Remove this availability window?')) return
  error.value = ''
  notice.value = ''
  const input = { clinicId: props.clinicId, providerId: providerId.value, action }
  const instant = (field: 'start' | 'end') => {
    const candidates = choices.value[field]
    return candidates.length === 1
      ? candidates[0]
      : candidates.find((candidate) => candidate === times[field].offsetChoice)
  }
  const startsAt = instant('start')
  const endsAt = instant('end')
  if (action !== 'delete' && (!startsAt || !endsAt || startsAt >= endsAt)) {
    error.value =
      'Choose valid clinic times with the end after the start. Select an offset for repeated times.'
    return
  }

  const body = {
    ...input,
    ...(action !== 'create' ? { windowId } : {}),
    ...(action !== 'delete' ? { startsAt, endsAt } : {}),
  }
  await submit(availabilityChangeSchema, body, async (validated) => {
    await $fetch('/api/providers/availability', { method: 'POST', body: validated })
    if (action !== 'delete' || currentWindow.value === windowId) edit()
    notice.value =
      action === 'delete' ? 'Availability window removed.' : 'Availability window saved.'
    await Promise.all([windows.refresh(), providers.refresh()])
  })
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm text-muted">
      Enter times in {{ timezone }}. Existing active appointments must remain inside provider hours.
    </p>
    <label class="grid max-w-md gap-1 text-sm font-medium">
      Availability provider
      <select v-model="providerId" class="rounded-md border border-default bg-default p-2">
        <option value="" disabled>Choose a provider</option>
        <option v-for="provider in providers.data.value" :key="provider.id" :value="provider.id">
          {{ provider.name }}
        </option>
      </select>
    </label>
    <p v-if="providers.error.value" role="alert" class="text-error">
      Providers could not be loaded.
    </p>
    <template v-if="providerId">
      <form
        class="space-y-3"
        @submit.prevent="save(currentWindow ? 'update' : 'create', currentWindow)"
      >
        <div class="grid gap-3 sm:grid-cols-2">
          <div v-for="(label, field) in labels" :key="field" class="space-y-2">
            <label class="grid gap-1 text-sm font-medium">
              {{ label }}
              <input
                :value="times[field].text"
                type="datetime-local"
                required
                class="w-full rounded-md border border-default bg-default p-2"
                @input="changeTime(field, $event)"
              />
            </label>
            <label v-if="choices[field].length > 1" class="grid gap-1 text-sm font-medium">
              {{ label }} offset
              <select
                v-model="times[field].offsetChoice"
                required
                class="rounded-md border border-default bg-default p-2"
              >
                <option value="" disabled>Choose a timezone offset</option>
                <option v-for="instant in choices[field]" :key="instant" :value="instant">
                  {{ formatClinicTime(instant, timezone, false) }}
                </option>
              </select>
            </label>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <UButton type="submit" :disabled="pending" :aria-busy="pending">{{
            pending
              ? 'Saving window…'
              : currentWindow
                ? 'Save window changes'
                : 'Add availability window'
          }}</UButton>
          <UButton v-if="currentWindow" variant="outline" @click="edit()">Discard edits</UButton>
        </div>
      </form>
      <p v-if="notice" role="status" class="text-success">{{ notice }}</p>
      <p v-if="error" role="alert" class="text-error">{{ error }}</p>
      <p v-if="windows.error.value" role="alert" class="text-error">
        Availability windows could not be loaded.
      </p>
      <p v-else-if="windows.pending.value" role="status" class="text-muted">
        Loading availability…
      </p>
      <p v-else-if="windows.data.value?.windows.length === 0" class="text-muted">
        No future windows for this provider.
      </p>
      <ul v-if="windows.data.value?.windows.length" class="divide-y divide-default">
        <li
          v-for="entry in windows.data.value.windows"
          :key="entry.id"
          class="flex flex-wrap items-center gap-2 py-2"
        >
          <span class="grow"
            >{{ formatClinicTime(entry.startsAt, timezone) }} to
            {{ formatClinicTime(entry.endsAt, timezone) }}</span
          >
          <UButton
            v-if="Date.parse(entry.startsAt) > Date.now()"
            size="sm"
            variant="outline"
            @click="edit(entry)"
            >Edit window</UButton
          >
          <UButton
            size="sm"
            variant="outline"
            color="error"
            :disabled="pending"
            @click="save('delete', entry.id)"
            >Remove window</UButton
          >
        </li>
      </ul>
      <div v-if="page > 1 || windows.data.value?.hasNextPage" class="flex gap-2">
        <UButton
          variant="outline"
          :disabled="page <= 1"
          @click="
            () => {
              page--
            }
          "
          >Previous windows</UButton
        >
        <UButton
          variant="outline"
          :disabled="!windows.data.value?.hasNextPage"
          @click="
            () => {
              page++
            }
          "
          >More windows</UButton
        >
      </div>
    </template>
  </div>
</template>
