<script setup lang="ts">
import type { PublishedPolicySource } from '~/shared/assistant.schema'
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'Policy source | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
const route = useRoute()
const request = useRequestFetch()
const { data: source, status } = await useAsyncData(
  () => 'assistant-source:' + route.fullPath,
  () =>
    request<PublishedPolicySource>(
      '/api/assistant/sources/' + encodeURIComponent(String(route.params.id)),
      {
        query: { clinicId: clinic.value?.clinicId, version: route.query.version },
      },
    ),
)
</script>

<template>
  <main class="mx-auto max-w-2xl space-y-4 px-4 py-8">
    <NuxtLink
      :to="{ path: '/patient/assistant', query: { clinic: clinic?.clinicId } }"
      class="text-primary underline"
    >
      Clinic assistant
    </NuxtLink>
    <p v-if="status === 'pending'" role="status">Loading policy…</p>
    <article v-else-if="source" class="space-y-4 break-words rounded-xl border border-default p-4">
      <h1 class="text-2xl font-semibold">{{ source.title }}</h1>
      <p class="text-sm text-muted">Fictional clinic policy · Version {{ source.version }}</p>
      <p class="whitespace-pre-wrap">{{ source.text }}</p>
    </article>
    <p v-else role="alert">This policy version is unavailable.</p>
  </main>
</template>
