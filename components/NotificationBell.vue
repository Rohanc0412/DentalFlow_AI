<script setup lang="ts">
const props = defineProps<{ clinicId: string }>()
const request = useRequestFetch()
const { data, refresh } = useAsyncData(
  () => 'notifications:unread:' + props.clinicId,
  () => request('/api/notifications/unread-count', { query: { clinicId: props.clinicId } }),
)

function refreshCount() {
  void refresh()
}

onMounted(() => window.addEventListener('focus', refreshCount))
onBeforeUnmount(() => window.removeEventListener('focus', refreshCount))
</script>

<template>
  <UButton
    variant="outline"
    color="neutral"
    :to="{ path: '/patient/notifications', query: { clinic: clinicId } }"
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="size-4 shrink-0"
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 5-1 7-3 9h18c-2-2-3-4-3-9Z" />
      <path d="M10 21h4" />
    </svg>
    Notifications
    <span v-if="data && data.unread > 0" class="rounded-full bg-primary/10 px-2 text-primary">
      {{ data.unread }} unread
    </span>
  </UButton>
</template>
