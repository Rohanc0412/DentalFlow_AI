<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

withDefaults(defineProps<{ to?: RouteLocationRaw }>(), { to: '/' })
</script>

<template>
  <NuxtLink :to="to" class="inline-flex items-center gap-2.5 rounded-lg font-bold tracking-tight">
    <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-[#115e59] text-white">
      <UIcon name="i-portal-brand" class="size-5" aria-hidden="true" />
    </span>
    <span>DentalFlow <span class="font-semibold">AI</span></span>
  </NuxtLink>
</template>
