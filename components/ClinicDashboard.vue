<script setup lang="ts">
import { dashboardPath, type ClinicRole } from '~/shared/auth.schema'

const props = defineProps<{ role: ClinicRole }>()
const route = useRoute()
const viewer = useClinicViewer()
const activeClinic = computed(() =>
  viewer.value?.memberships.find(
    (membership) =>
      membership.role === props.role &&
      (route.query.clinic === undefined || route.query.clinic === membership.clinicId),
  ),
)
const titles = { patient: 'Patient portal', staff: 'Staff portal', admin: 'Clinic administration' }
useHead({ title: () => titles[props.role] + ' | DentalFlow AI' })
const interactive = ref(false)
onMounted(() => {
  interactive.value = true
})
const { signingOut, error, signOut } = useClinicSignOut()
</script>

<template>
  <main class="min-h-screen bg-elevated px-5 py-10">
    <div class="mx-auto max-w-3xl">
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="text-sm font-medium text-primary">{{ activeClinic?.clinicName }}</p>
          <h1 class="mt-1 text-3xl font-semibold tracking-tight">{{ titles[role] }}</h1>
        </div>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="!interactive || signingOut"
          :aria-busy="signingOut"
          @click="signOut"
        >
          {{ signingOut ? 'Signing out…' : 'Sign out' }}
        </UButton>
      </header>
      <p v-if="error" role="alert" class="mt-3 text-sm text-error">{{ error }}</p>
      <section class="mt-6 rounded-xl border border-default bg-default p-5" aria-label="Account">
        <p class="font-medium">{{ viewer?.name }}</p>
        <p class="text-sm text-muted">{{ viewer?.email }}</p>
      </section>
      <div v-if="activeClinic" class="mt-5 flex flex-wrap gap-3">
        <NotificationBell v-if="role === 'patient'" :clinic-id="activeClinic.clinicId" />
        <UButton
          v-if="role === 'patient'"
          :to="{ path: '/patient/book', query: { clinic: activeClinic.clinicId } }"
        >
          Book an appointment
        </UButton>
        <UButton
          :to="{ path: `/${role}/appointments`, query: { clinic: activeClinic.clinicId } }"
          variant="outline"
        >
          {{ role === 'patient' ? 'My appointments' : 'Clinic appointments' }}
        </UButton>
        <UButton
          :to="{ path: `/${role}/intake`, query: { clinic: activeClinic.clinicId } }"
          variant="outline"
        >
          {{ role === 'patient' ? 'My patient intake' : 'Intake review' }}
        </UButton>
        <UButton
          :to="{ path: `/${role}/documents`, query: { clinic: activeClinic.clinicId } }"
          variant="outline"
        >
          {{ role === 'patient' ? 'My documents' : 'Clinic documents' }}
        </UButton>
        <UButton
          :to="{
            path: role === 'patient' ? '/patient/assistant' : `/${role}/knowledge`,
            query: { clinic: activeClinic.clinicId },
          }"
          variant="outline"
        >
          {{ role === 'patient' ? 'Clinic assistant' : 'Clinic knowledge' }}
        </UButton>
      </div>
      <nav
        v-if="viewer && viewer.memberships.length > 1"
        aria-label="Your clinic portals"
        class="mt-5 flex flex-wrap gap-3"
      >
        <NuxtLink
          v-for="membership in viewer.memberships"
          :key="membership.clinicId + membership.role"
          :to="dashboardPath(membership)"
          class="text-sm text-primary underline"
        >
          {{ membership.clinicName }} · {{ titles[membership.role] }}
        </NuxtLink>
      </nav>
      <ClinicInvitationForm
        v-if="interactive && role === 'admin' && activeClinic"
        :key="activeClinic.clinicId"
        :clinic-id="activeClinic.clinicId"
      />
      <p class="mt-8 text-sm text-muted">Fictional demo. Use synthetic information only.</p>
    </div>
  </main>
</template>
