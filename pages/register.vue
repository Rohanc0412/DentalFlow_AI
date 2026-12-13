<script setup lang="ts">
import { registrationSchema } from '~/shared/auth.schema'

useHead({ title: 'Patient registration | DentalFlow AI' })
const registration = reactive({ name: '', clinicId: '', email: '', password: '' })
const { data: clinics, error: clinicsError } = await useFetch('/api/auth/clinics')
const { pending, error, submit } = useAuthForm()
const submitted = ref(false)

function register() {
  return submit(registrationSchema, registration, async (body) => {
    await $fetch('/api/auth/register', { method: 'POST', body })
    registration.password = ''
    submitted.value = true
  })
}
</script>

<template>
  <AuthCard title="Register as a patient">
    <p v-if="submitted" role="status" class="text-sm">Check your email for a confirmation link.</p>
    <form v-else method="post" class="space-y-4" @submit.prevent="register">
      <UFormField label="Name" name="name" required>
        <UInput
          v-model="registration.name"
          name="name"
          autocomplete="name"
          maxlength="100"
          class="w-full"
          required
        />
      </UFormField>
      <div class="space-y-1">
        <label for="registration-clinic" class="text-sm font-medium">Clinic</label>
        <select
          id="registration-clinic"
          v-model="registration.clinicId"
          required
          class="w-full rounded-md border border-default bg-default px-3 py-2 text-sm"
        >
          <option value="" disabled>Choose a clinic</option>
          <option v-for="clinic in clinics" :key="clinic.id" :value="clinic.id">
            {{ clinic.name }}
          </option>
        </select>
      </div>
      <UFormField label="Email" name="email" required>
        <UInput
          v-model="registration.email"
          name="email"
          type="email"
          autocomplete="email"
          maxlength="254"
          class="w-full"
          required
        />
      </UFormField>
      <PasswordField v-model="registration.password" autocomplete="new-password" />
      <p v-if="error || clinicsError" role="alert" class="text-sm text-error">
        {{ error || 'Clinics are temporarily unavailable.' }}
      </p>
      <UButton type="submit" :disabled="pending || !clinics?.length" :aria-busy="pending" block>
        {{ pending ? 'Registering…' : 'Register' }}
      </UButton>
    </form>
    <NuxtLink to="/login" class="mt-4 inline-block text-sm text-primary underline"
      >Back to sign in</NuxtLink
    >
  </AuthCard>
</template>
