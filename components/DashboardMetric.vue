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
  <div class="surface relative min-w-0 p-3 sm:p-4" :class="{ 'sm:pr-14': icon }">
    <dt class="text-sm leading-snug font-medium text-muted">
      <NuxtLink v-if="to" :to="to" class="rounded-sm text-primary hover:underline">{{
        label
      }}</NuxtLink>
      <span v-else>{{ label }}</span>
      <span
        v-if="icon"
        class="icon-tile absolute top-4 right-4 hidden size-8 sm:grid"
        aria-hidden="true"
      >
        <UIcon :name="icon" class="size-4" />
      </span>
    </dt>
    <dd
      class="mt-1.5 text-lg font-bold tracking-tight tabular-nums sm:text-2xl"
      :data-metric="label"
    >
      {{ value }}
    </dd>
  </div>
</template>
