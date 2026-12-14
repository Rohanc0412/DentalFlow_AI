<script setup lang="ts">
import { INTAKE_ACKNOWLEDGMENTS, INTAKE_STEPS } from '~/shared/intake-fields'

defineProps<{ values: unknown; errors?: Record<string, string> }>()

function readableValue(values: unknown, key: string) {
  if (values === null || typeof values !== 'object') return 'Not provided'
  const value: unknown = Reflect.get(values, key)
  if (typeof value === 'boolean') return value ? 'Confirmed' : 'Not confirmed'
  return typeof value === 'string' && value.trim() ? value : 'Not provided'
}
</script>

<template>
  <p v-if="errors?.form" class="text-sm text-error">{{ errors.form }}</p>
  <div class="grid gap-5 sm:grid-cols-2">
    <section v-for="group in INTAKE_STEPS" :key="group.title" class="space-y-2">
      <h3 class="font-semibold">{{ group.title }}</h3>
      <dl class="space-y-2 text-sm">
        <div v-for="field in group.fields" :key="field.key">
          <dt class="text-muted">{{ field.label }}</dt>
          <dd class="whitespace-pre-wrap wrap-anywhere">{{ readableValue(values, field.key) }}</dd>
          <dd v-if="errors?.[field.key]" class="text-error">{{ errors[field.key] }}</dd>
        </div>
      </dl>
    </section>
    <section class="space-y-2">
      <h3 class="font-semibold">Acknowledgments</h3>
      <dl class="space-y-2 text-sm">
        <div v-for="(label, field) in INTAKE_ACKNOWLEDGMENTS" :key="field">
          <dt class="text-muted">{{ label }}</dt>
          <dd>{{ readableValue(values, field) }}</dd>
          <dd v-if="errors?.[field]" class="text-error">{{ errors[field] }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>
