<script setup lang="ts">
import { dashboardPath, type ClinicMembership } from '~/shared/auth.schema'

defineProps<{ clinic: ClinicMembership; title: string }>()
</script>

<template>
  <header class="mb-6 space-y-2 border-b border-default pb-4">
    <UButton :to="dashboardPath(clinic)" variant="link" icon="i-portal-back" class="px-0"
      >Back to dashboard</UButton
    >
    <p class="text-sm font-medium text-primary">{{ clinic.clinicName }}</p>
    <h1 class="page-title">{{ title }}</h1>
    <p class="text-sm text-muted">Fictional demo. Use synthetic information only.</p>
  </header>
</template>
