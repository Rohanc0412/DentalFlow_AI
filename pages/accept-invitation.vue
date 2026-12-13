<script setup lang="ts">
import { acceptInvitationSchema } from '~/shared/auth.schema'

useHead({ title: 'Accept clinic invitation | DentalFlow AI' })
const route = useRoute()
const { pending, error, submit } = useAuthForm()

function acceptInvitation() {
  return submit(acceptInvitationSchema, { invitationId: route.query.invitation }, async (body) => {
    await $fetch('/api/invitations/accept', { method: 'POST', body })
    await navigateTo('/portal', { replace: true })
  })
}
</script>

<template>
  <AuthCard title="Accept clinic invitation">
    <p class="mb-4 text-sm text-muted">
      Sign in with the email address the clinic administrator invited.
    </p>
    <form method="post" class="space-y-4" @submit.prevent="acceptInvitation">
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <UButton type="submit" :disabled="pending" :aria-busy="pending" block>
        {{ pending ? 'Accepting…' : 'Accept invitation' }}
      </UButton>
    </form>
    <NuxtLink
      :to="{ path: '/login', query: { invitation: route.query.invitation } }"
      class="mt-4 inline-block text-sm text-primary underline"
    >
      Sign in
    </NuxtLink>
  </AuthCard>
</template>
