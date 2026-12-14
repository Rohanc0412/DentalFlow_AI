<script setup lang="ts">
import { passwordResetSchema } from '~/shared/auth.schema'

useHead({ title: 'Reset password | DentalFlow AI' })
const route = useRoute()
const password = ref('')
const { pending, error, submit } = useAuthForm()

function resetPassword() {
  return submit(
    passwordResetSchema,
    { token: route.query.token, password: password.value },
    async (body) => {
      await $fetch('/api/auth/reset', { method: 'POST', body })
      await navigateTo('/login', { replace: true })
    },
  )
}
</script>

<template>
  <AuthCard title="Choose a new password">
    <form method="post" class="space-y-4" @submit.prevent="resetPassword">
      <PasswordField v-model="password" autocomplete="new-password" />
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <UButton type="submit" :disabled="pending" :aria-busy="pending" block>
        {{ pending ? 'Saving…' : 'Save password' }}
      </UButton>
    </form>
  </AuthCard>
</template>
