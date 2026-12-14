<script setup lang="ts">
import { CLINIC_PORTAL_TITLES, clinicRoleSchema, dashboardPath } from '~/shared/auth.schema'
import { staffLocation } from '~/shared/staff-navigation'

const route = useRoute()
const viewer = useClinicViewer()
const clinic = computed(() => {
  const role = clinicRoleSchema.safeParse(route.meta.clinicRole)
  if (!role.success || role.data === 'patient') return undefined
  return viewer.value?.memberships.find(
    (item) =>
      item.role === role.data &&
      (route.query.clinic === undefined || route.query.clinic === item.clinicId),
  )
})
const destinations = computed(() => [
  { page: 'dashboard', label: 'Overview' },
  { page: 'appointments', label: 'Clinic appointments' },
  { page: 'patients', label: 'Patients' },
  { page: 'intake', label: 'Intake review' },
  { page: 'documents', label: 'Clinic documents' },
  { page: 'work-queue', label: 'Work queue' },
  { page: 'tasks', label: 'Tasks' },
  { page: 'knowledge', label: 'Knowledge base' },
  { page: 'notifications', label: 'Notifications' },
  { page: 'analytics', label: 'Analytics' },
  ...(clinic.value?.role === 'admin' ? [{ page: 'activity', label: 'Activity history' }] : []),
])
const mobileOpen = ref(false)
const interactive = ref(false)
onMounted(() => {
  interactive.value = true
})
watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
  },
)
function active(path: string) {
  return route.path === path || route.path.startsWith(path + '/')
}
const { signingOut, error, signOut } = useClinicSignOut()
</script>

<template>
  <div v-if="clinic" class="min-h-screen bg-elevated lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
    <aside class="border-b border-default bg-default px-4 py-4 lg:border-r lg:border-b-0">
      <a href="#clinic-content" class="sr-only focus:not-sr-only">Skip to content</a>
      <div class="flex items-center justify-between lg:block">
        <NuxtLink :to="dashboardPath(clinic)" class="font-semibold text-primary"
          >DentalFlow AI</NuxtLink
        >
        <UButton
          class="lg:hidden"
          color="neutral"
          variant="outline"
          aria-controls="staff-navigation"
          :aria-expanded="mobileOpen"
          :disabled="!interactive"
          @click="
            () => {
              mobileOpen = !mobileOpen
            }
          "
        >
          {{ mobileOpen ? 'Close menu' : 'Menu' }}
        </UButton>
      </div>
      <p class="mt-1 text-sm text-muted">{{ clinic.clinicName }}</p>
      <div :class="mobileOpen ? 'block' : 'hidden lg:block'">
        <nav id="staff-navigation" aria-label="Clinic operations" class="mt-5 grid gap-1">
          <NuxtLink
            v-for="item in destinations"
            :key="item.page"
            :to="staffLocation(clinic, item.page)"
            :aria-current="active(staffLocation(clinic, item.page).path) ? 'page' : undefined"
            class="rounded-md px-3 py-2 text-sm"
            :class="
              active(staffLocation(clinic, item.page).path)
                ? 'bg-primary/10 font-semibold text-primary'
                : 'hover:bg-elevated'
            "
          >
            {{ item.label }}
          </NuxtLink>
          <NuxtLink
            v-if="clinic.role === 'admin'"
            :to="{ ...dashboardPath(clinic), hash: '#clinic-settings' }"
            class="rounded-md px-3 py-2 text-sm hover:bg-elevated"
            >Clinic settings</NuxtLink
          >
        </nav>
        <div class="mt-5 border-t border-default pt-4">
          <p class="break-words text-sm font-medium">{{ viewer?.name }}</p>
          <p class="break-words text-xs text-muted">{{ viewer?.email }}</p>
          <div v-if="viewer && viewer.memberships.length > 1" class="mt-3 grid gap-2">
            <NuxtLink
              v-for="membership in viewer.memberships.filter(
                (item) => item.clinicId !== clinic?.clinicId,
              )"
              :key="membership.clinicId"
              :to="dashboardPath(membership)"
              class="text-xs text-primary underline"
            >
              {{ membership.clinicName }} · {{ CLINIC_PORTAL_TITLES[membership.role] }}
            </NuxtLink>
          </div>
          <UButton
            class="mt-3"
            color="neutral"
            variant="outline"
            :disabled="!interactive"
            :loading="signingOut"
            @click="signOut"
          >
            Sign out
          </UButton>
          <p v-if="error" role="alert" class="mt-2 text-sm text-error">{{ error }}</p>
        </div>
      </div>
    </aside>
    <div id="clinic-content" class="min-w-0" tabindex="-1"><slot /></div>
  </div>
</template>
