<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

defineProps<{
  label: string
  value: string | number
  to?: RouteLocationRaw
  icon?: string
}>()
</script>

<template>
  <div class="surface flex min-w-0 items-start justify-between gap-2 p-3 sm:p-4">
    <div class="min-w-0">
      <dt class="text-sm leading-snug font-medium text-muted">
        <NuxtLink v-if="to" :to="to" class="rounded-sm text-primary hover:underline">{{
          label
        }}</NuxtLink>
        <span v-else>{{ label }}</span>
      </dt>
      <dd
        class="mt-1.5 text-lg font-bold tracking-tight tabular-nums sm:text-2xl"
        :data-metric="label"
      >
        {{ value }}
      </dd>
    </div>
    <span v-if="icon" class="icon-tile hidden size-8 sm:grid">
      <UIcon :name="icon" class="size-4" aria-hidden="true" />
    </span>
  </div>
</template>
