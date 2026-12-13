<script setup lang="ts">
import { loginSchema, acceptInvitationSchema } from '~/shared/auth.schema'

useHead({ title: 'Sign in | DentalFlow AI' })
const route = useRoute()
const credentials = reactive({ email: '', password: '' })
const { pending, error, submit } = useAuthForm()

function signIn() {
  return submit(loginSchema, credentials, async (body) => {
    await $fetch('/api/auth/login', { method: 'POST', body })
    const invite = acceptInvitationSchema.safeParse({ invitationId: route.query.invitation })
    await navigateTo(
      invite.success
        ? {
            path: '/accept-invitation',
            query: { invitation: invite.data.invitationId },
          }
        : '/portal',
    )
  })
}
</script>

<template>
  <AuthCard title="Sign in">
    <form method="post" class="space-y-4" @submit.prevent="signIn">
      <UFormField label="Email" name="email" required>
        <UInput
          v-model="credentials.email"
          name="email"
          type="email"
          autocomplete="email"
          maxlength="254"
          class="w-full"
          required
        />
      </UFormField>
      <PasswordField v-model="credentials.password" autocomplete="current-password" />
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <UButton type="submit" :disabled="pending" :aria-busy="pending" block>
        {{ pending ? 'Signing in…' : 'Sign in' }}
      </UButton>
    </form>
    <nav class="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <NuxtLink to="/register" class="text-primary underline">Register as a patient</NuxtLink>
      <NuxtLink to="/forgot-password" class="text-primary underline">Forgot password?</NuxtLink>
    </nav>
  </AuthCard>
</template>
