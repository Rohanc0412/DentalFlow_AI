<script setup lang="ts">
defineProps<{ clinicId: string; timezone: string }>()
const view = ref<'availability' | 'services'>('availability')
</script>

<template>
  <section
    class="space-y-4 rounded-xl border border-default bg-default p-4 sm:p-6"
    aria-labelledby="settings-heading"
  >
    <h2 id="settings-heading" class="text-lg font-semibold">Scheduling settings</h2>
    <div class="flex flex-wrap gap-2">
      <UButton
        :variant="view === 'availability' ? 'solid' : 'outline'"
        :aria-pressed="view === 'availability'"
        @click="
          () => {
            view = 'availability'
          }
        "
        >Provider availability</UButton
      >
      <UButton
        :variant="view === 'services' ? 'solid' : 'outline'"
        :aria-pressed="view === 'services'"
        @click="
          () => {
            view = 'services'
          }
        "
        >Dental services</UButton
      >
    </div>
    <ProviderAvailabilityForm
      v-if="view === 'availability'"
      :clinic-id="clinicId"
      :timezone="timezone"
    />
    <ServiceCatalogForm v-else :clinic-id="clinicId" />
  </section>
</template>
