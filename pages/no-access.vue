<script setup lang="ts">
useHead({ title: 'Clinic access unavailable | DentalFlow AI' })
const { signingOut, error, signOut } = useClinicSignOut()
</script>

<template>
  <AuthCard title="Clinic access unavailable">
    <p class="text-sm text-muted">
      This account does not have access to the requested clinic or role.
    </p>
    <nav class="mt-4 flex flex-wrap items-center gap-4 text-sm">
      <NuxtLink class="text-primary underline" to="/portal">Open my clinic portal</NuxtLink>
      <UButton
        color="neutral"
        variant="outline"
        :disabled="signingOut"
        :aria-busy="signingOut"
        @click="signOut"
      >
        {{ signingOut ? 'Signing out…' : 'Sign out' }}
      </UButton>
    </nav>
    <p v-if="error" role="alert" class="mt-3 text-sm text-error">{{ error }}</p>
  </AuthCard>
</template>
