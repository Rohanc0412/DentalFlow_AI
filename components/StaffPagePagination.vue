<script setup lang="ts">
defineProps<{ page: number; hasNextPage: boolean; pending: boolean }>()
const emit = defineEmits<{ change: [page: number] }>()
</script>

<template>
  <nav
    v-if="page > 1 || hasNextPage"
    aria-label="Result pages"
    class="flex flex-wrap items-center gap-3"
  >
    <UButton variant="outline" :disabled="pending || page === 1" @click="emit('change', page - 1)">
      Previous page
    </UButton>
    <span class="text-sm text-muted">Page {{ page }}</span>
    <UButton
      variant="outline"
      :disabled="pending || !hasNextPage"
      @click="emit('change', page + 1)"
    >
      Next page
    </UButton>
  </nav>
</template>
