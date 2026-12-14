<script setup lang="ts">
import type { SchedulingService } from '~/shared/appointment'
import { serviceChangeSchema } from '~/shared/appointment.schema'

const props = defineProps<{ clinicId: string }>()
const form = reactive({ serviceId: '', name: '', durationMinutes: 30, active: true })
const notice = ref('')
const { pending, error, submit } = useAuthForm()
const services = useFetch<SchedulingService[]>('/api/services', {
  query: { clinicId: props.clinicId },
  server: false,
})

function edit(service?: SchedulingService) {
  form.serviceId = service?.id ?? ''
  form.name = service?.name ?? ''
  form.durationMinutes = service?.durationMinutes ?? 30
  form.active = service?.active ?? true
  error.value = ''
}

async function save() {
  notice.value = ''
  await submit(
    serviceChangeSchema,
    { clinicId: props.clinicId, ...form, serviceId: form.serviceId || undefined },
    async (body) => {
      await $fetch('/api/services', { method: 'POST', body })
      edit()
      notice.value = 'Dental service saved.'
      await services.refresh()
    },
  )
}
</script>

<template>
  <div class="space-y-4">
    <form class="grid gap-3 sm:grid-cols-2" @submit.prevent="save">
      <UFormField label="Service name" name="service-name" required>
        <UInput v-model="form.name" required maxlength="100" class="w-full" />
      </UFormField>
      <label class="grid gap-1 text-sm font-medium"
        >Duration in minutes
        <input
          v-model.number="form.durationMinutes"
          type="number"
          min="1"
          max="720"
          required
          class="w-full rounded-md border border-default bg-default p-2"
        />
      </label>
      <label class="flex items-center gap-2 text-sm font-medium sm:col-span-2">
        <input v-model="form.active" type="checkbox" /> Available for booking
      </label>
      <div class="flex flex-wrap gap-2 sm:col-span-2">
        <UButton type="submit" :disabled="pending" :aria-busy="pending">{{
          pending
            ? 'Saving service…'
            : form.serviceId
              ? 'Save service changes'
              : 'Add dental service'
        }}</UButton>
        <UButton v-if="form.serviceId" variant="outline" @click="edit()">Discard edits</UButton>
      </div>
    </form>
    <p v-if="notice" role="status" class="text-success">{{ notice }}</p>
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <p v-if="services.error.value" role="alert" class="text-error">
      Dental services could not be loaded.
    </p>
    <p v-else-if="services.pending.value" role="status" class="text-muted">Loading services…</p>
    <p v-else-if="services.data.value?.length === 0" class="text-muted">
      No dental services have been added.
    </p>
    <ul v-if="services.data.value?.length" class="divide-y divide-default">
      <li
        v-for="service in services.data.value"
        :key="service.id"
        class="flex flex-wrap items-center gap-2 py-2"
      >
        <span class="grow"
          >{{ service.name }} · {{ service.durationMinutes }} min ·
          {{ service.active ? 'Active' : 'Inactive' }}</span
        >
        <UButton size="sm" variant="outline" @click="edit(service)">Edit service</UButton>
      </li>
    </ul>
  </div>
</template>
