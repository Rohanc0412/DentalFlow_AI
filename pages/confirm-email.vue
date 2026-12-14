<script setup lang="ts">
import { confirmationSchema } from '~/shared/auth.schema'

useHead({ title: 'Confirm email | DentalFlow AI' })
const route = useRoute()
const { pending, error, submit } = useAuthForm()

function confirmEmail() {
  return submit(confirmationSchema, { token: route.query.token }, async (body) => {
    await $fetch('/api/auth/confirm', { method: 'POST', body })
    await navigateTo('/portal', { replace: true })
  })
}
</script>

<template>
  <AuthCard title="Confirm your email">
    <form method="post" class="space-y-4" @submit.prevent="confirmEmail">
      <p class="text-sm text-muted">Confirm your email to open your clinic portal.</p>
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <UButton type="submit" :disabled="pending" :aria-busy="pending" block>
        {{ pending ? 'Confirming…' : 'Confirm email' }}
      </UButton>
    </form>
  </AuthCard>
</template>
