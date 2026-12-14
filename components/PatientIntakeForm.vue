<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import { INTAKE_ACKNOWLEDGMENTS, INTAKE_STEPS } from '~/shared/intake-fields'
import type { IntakeRecord } from '~/shared/intake'

const props = defineProps<{ clinic: ClinicMembership; intake: IntakeRecord }>()
const emit = defineEmits<{ submitted: [id: string] }>()
const { form, errors, currentId, pending, error, notice, validate, saveDraft, submitForm } =
  useIntakeForm(props.clinic, props.intake)
const step = ref(0)
const heading = ref<HTMLElement>()
const steps = [...INTAKE_STEPS.map(({ title }) => title), 'Review and submit']
const activeGroup = computed(() => INTAKE_STEPS[step.value])
const today = new Date().toISOString().slice(0, 10)
const summaryError = computed(() => Object.keys(errors.value).length > 0)

async function moveTo(next: number) {
  errors.value = {}
  step.value = next
  await nextTick()
  heading.value?.focus()
}

async function next() {
  if (activeGroup.value && validate(activeGroup.value.fields.map(({ key }) => key))) {
    await moveTo(step.value + 1)
  }
}

async function finish() {
  if (await submitForm()) emit('submitted', currentId.value)
}
</script>

<template>
  <form class="space-y-5" novalidate @submit.prevent="activeGroup ? next() : finish()">
    <ol class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" aria-label="Intake form progress">
      <li
        v-for="(title, index) in steps"
        :key="title"
        :aria-current="index === step ? 'step' : undefined"
        :class="
          index === step
            ? 'border-clinic-accent bg-clinic-soft font-bold text-clinic-dark'
            : 'border-default bg-elevated text-muted'
        "
        class="rounded-lg border px-2.5 py-2"
      >
        {{ index + 1 }}. {{ title }}
      </li>
    </ol>
    <h2 ref="heading" tabindex="-1" class="section-title">{{ steps[step] }}</h2>
    <p v-if="activeGroup?.title === 'Visit and history'" class="text-sm text-muted">
      Use a fictional example. Enter “None” for dental visits and procedures if appropriate.
    </p>
    <p v-if="summaryError" role="alert" class="text-sm text-error">Check the highlighted fields.</p>
    <fieldset :disabled="pending" class="space-y-4">
      <template v-if="activeGroup">
        <div v-for="field in activeGroup.fields" :key="field.key" class="space-y-1">
          <label :for="field.key" class="block text-sm font-medium">
            {{ field.label }} <span v-if="field.optional" class="text-muted">(optional)</span>
          </label>
          <UTextarea
            v-if="field.type === 'textarea'"
            :id="field.key"
            v-model="form[field.key]"
            :required="!field.optional"
            :maxlength="field.maxLength"
            class="w-full"
            :aria-invalid="Boolean(errors[field.key])"
            :aria-describedby="errors[field.key] ? field.key + '-error' : undefined"
          />
          <UInput
            v-else
            :id="field.key"
            v-model="form[field.key]"
            :type="field.type"
            :required="!field.optional"
            :maxlength="field.maxLength"
            class="w-full"
            :min="field.type === 'date' ? '1900-01-01' : undefined"
            :max="field.type === 'date' ? today : undefined"
            :aria-invalid="Boolean(errors[field.key])"
            :aria-describedby="errors[field.key] ? field.key + '-error' : undefined"
          />
          <p v-if="errors[field.key]" :id="field.key + '-error'" class="text-sm text-error">
            {{ errors[field.key] }}
          </p>
        </div>
      </template>
      <template v-else>
        <IntakeFormSummary :values="form" :errors="errors" />
        <div v-for="(label, field) in INTAKE_ACKNOWLEDGMENTS" :key="field" class="space-y-1">
          <label class="flex items-start gap-2 text-sm">
            <input
              v-model="form[field]"
              type="checkbox"
              required
              class="mt-1 accent-primary"
              :aria-invalid="Boolean(errors[field])"
              :aria-describedby="errors[field] ? field + '-error' : undefined"
            />
            {{ label }}
          </label>
          <p v-if="errors[field]" :id="field + '-error'" class="text-sm text-error">
            {{ errors[field] }}
          </p>
        </div>
      </template>
    </fieldset>
    <p v-if="pending" role="status" class="text-sm text-muted">Saving intake…</p>
    <p v-else-if="notice" role="status" class="text-sm text-success">{{ notice }}</p>
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    <div class="flex flex-wrap gap-2 border-t border-default pt-4">
      <UButton
        v-if="step > 0"
        type="button"
        variant="outline"
        :disabled="pending"
        @click="moveTo(step - 1)"
      >
        Previous
      </UButton>
      <UButton type="button" variant="outline" :disabled="pending" @click="saveDraft"
        >Save draft</UButton
      >
      <UButton type="submit" :disabled="pending">{{
        activeGroup ? 'Next' : 'Submit intake'
      }}</UButton>
    </div>
  </form>
</template>
