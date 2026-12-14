<script setup lang="ts">
import { recoverySchema } from '~/shared/auth.schema'

useHead({ title: 'Forgot password | DentalFlow AI' })
const email = ref('')
const sent = ref(false)
const { pending, error, submit } = useAuthForm()

function recover() {
  return submit(recoverySchema, { email: email.value }, async (body) => {
    await $fetch('/api/auth/recover', { method: 'POST', body })
    sent.value = true
  })
}
</script>

<template>
  <AuthCard title="Forgot your password?">
    <p v-if="sent" role="status" class="text-sm">
      If the account exists, check your email for a reset link.
    </p>
    <form v-else method="post" class="space-y-4" @submit.prevent="recover">
      <UFormField label="Email" name="email" required>
        <UInput
          v-model="email"
          name="email"
          type="email"
          autocomplete="email"
          maxlength="254"
          class="w-full"
          required
        />
      </UFormField>
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <UButton type="submit" :disabled="pending" :aria-busy="pending" block>
        {{ pending ? 'Sending…' : 'Send reset link' }}
      </UButton>
    </form>
    <NuxtLink to="/login" class="mt-4 inline-block text-sm text-primary underline"
      >Back to sign in</NuxtLink
    >
  </AuthCard>
</template>
