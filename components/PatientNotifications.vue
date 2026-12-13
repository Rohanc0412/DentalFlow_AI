<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'

const props = defineProps<{ clinic: ClinicMembership }>()
const request = useRequestFetch()
const { data, error, status, refresh } = await useAsyncData(
  'notifications:list:' + props.clinic.clinicId,
  () => request('/api/notifications', { query: { clinicId: props.clinic.clinicId } }),
  { lazy: true },
)
const saving = ref(false)
const interactive = ref(false)
const writeError = ref('')
const formattedTimestamp = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  dateStyle: 'medium',
  timeStyle: 'short',
})

onMounted(() => {
  interactive.value = true
})

async function markRead(id?: string) {
  if (!interactive.value || saving.value) return
  saving.value = true
  writeError.value = ''
  const body = { clinicId: props.clinic.clinicId }
  try {
    if (id) await $fetch(`/api/notifications/${id}/read`, { method: 'PATCH', body })
    else await $fetch('/api/notifications/read-all', { method: 'POST', body })
    await refresh()
    await refreshNuxtData('notifications:unread:' + props.clinic.clinicId)
  } catch {
    writeError.value = 'Could not update your notifications. Try again.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="min-h-screen bg-elevated px-5 py-10">
    <div class="mx-auto max-w-3xl">
      <NuxtLink
        class="text-sm text-primary underline"
        :to="{ path: '/patient/dashboard', query: { clinic: clinic.clinicId } }"
      >
        Back to patient portal
      </NuxtLink>
      <header class="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="text-sm font-medium text-primary">{{ clinic.clinicName }}</p>
          <h1 class="mt-1 text-3xl font-semibold tracking-tight">Notifications</h1>
          <p v-if="data" aria-live="polite" class="mt-2 text-sm text-muted">
            {{ data.unread }} unread
          </p>
        </div>
        <UButton
          v-if="data && data.unread > 0"
          variant="outline"
          :disabled="!interactive || saving || status === 'pending'"
          @click="markRead()"
        >
          Mark all as read
        </UButton>
      </header>
      <p v-if="writeError" role="alert" class="mt-4 text-sm text-error">{{ writeError }}</p>
      <div v-if="error" role="alert" class="mt-6">
        <p>Could not load your notifications.</p>
        <UButton class="mt-2" variant="outline" @click="refresh()">Try again</UButton>
      </div>
      <p v-else-if="!data" role="status" class="mt-6 text-muted">Loading notifications…</p>
      <p v-else-if="!data.items.length" class="mt-6 text-muted">You have no notifications.</p>
      <ul v-else class="mt-6 space-y-3" aria-label="Recent notifications">
        <li
          v-for="item in data.items"
          :key="item.id"
          class="rounded-xl border border-default bg-default p-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p :class="{ 'font-semibold': !item.read_at }">{{ item.message }}</p>
              <p class="mt-1 text-sm text-muted">
                <time :datetime="item.created_at">
                  {{ formattedTimestamp.format(new Date(item.created_at)) }} UTC
                </time>
                <span v-if="!item.read_at"> · Unread</span>
              </p>
            </div>
            <UButton
              v-if="!item.read_at"
              size="sm"
              variant="ghost"
              :disabled="!interactive || saving"
              @click="markRead(item.id)"
            >
              Mark as read
            </UButton>
          </div>
          <NuxtLink
            v-if="item.event_type"
            :to="{
              path:
                item.event_type === 'intake_reminder' ? '/patient/intake' : '/patient/appointments',
              query: { clinic: clinic.clinicId },
            }"
            class="mt-2 inline-block text-sm text-primary underline"
          >
            {{ item.event_type === 'intake_reminder' ? 'Open my intake' : 'View my appointments' }}
          </NuxtLink>
        </li>
      </ul>
      <p class="mt-8 text-sm text-muted">Fictional demo. Use synthetic information only.</p>
    </div>
  </main>
</template>
