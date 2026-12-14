<script setup lang="ts">
import { dashboardPath } from '~/shared/auth.schema'

const route = useRoute()
const viewer = useClinicViewer()
const clinic = useSchedulingClinic('patient')
const { signingOut, error, signOut } = useClinicSignOut()
const ready = ref(false)
const mobileOpen = ref(false)
onMounted(() => {
  ready.value = true
})
watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
  },
)

const links = [
  { page: 'dashboard', label: 'Overview', icon: 'i-portal-home' },
  { page: 'appointments', label: 'Visits', icon: 'i-portal-calendar' },
  { page: 'intake', label: 'Intake', icon: 'i-portal-clipboard' },
  { page: 'documents', label: 'Documents', icon: 'i-portal-file' },
  { page: 'assistant', label: 'Assistant', icon: 'i-portal-message' },
]

function isActive(page: string) {
  const path = '/patient/' + page
  return (
    route.path === path ||
    route.path.startsWith(path + '/') ||
    (page === 'appointments' && route.path === '/patient/book')
  )
}
</script>

<template>
  <div v-if="clinic" class="min-h-screen bg-clinic-canvas">
    <header class="border-b border-default bg-default">
      <div class="mx-auto max-w-7xl px-4 sm:px-7">
        <a href="#patient-content" class="sr-only focus:not-sr-only">Skip to content</a>
        <div class="flex flex-wrap items-center justify-between gap-2 py-3">
          <BrandLink :to="dashboardPath(clinic)" />
          <div class="flex items-center gap-2">
            <span
              v-if="viewer"
              class="hidden max-w-48 truncate text-sm font-medium text-muted sm:inline"
              >{{ viewer.name }}</span
            >
            <UButton
              class="lg:hidden"
              color="neutral"
              variant="outline"
              :icon="mobileOpen ? 'i-portal-close' : 'i-portal-menu'"
              aria-controls="patient-navigation"
              :aria-expanded="mobileOpen"
              :disabled="!ready"
              @click="
                () => {
                  mobileOpen = !mobileOpen
                }
              "
              >{{ mobileOpen ? 'Close menu' : 'Menu' }}</UButton
            >
            <UButton
              color="neutral"
              variant="outline"
              :disabled="!ready || signingOut"
              :loading="signingOut"
              @click="signOut"
              >Sign out</UButton
            >
          </div>
        </div>
        <p v-if="error" role="alert" class="pb-3 text-sm text-error">{{ error }}</p>
        <nav
          id="patient-navigation"
          aria-label="Patient navigation"
          class="gap-1 border-t border-default py-2 lg:flex lg:flex-wrap"
          :class="mobileOpen ? 'grid grid-cols-2' : 'hidden'"
        >
          <NuxtLink
            v-for="item in links"
            :key="item.page"
            :to="{ path: '/patient/' + item.page, query: { clinic: clinic.clinicId } }"
            :aria-current="isActive(item.page) ? 'page' : undefined"
            class="flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold"
            :class="
              isActive(item.page)
                ? 'bg-clinic-soft text-clinic-dark'
                : 'text-muted hover:bg-elevated'
            "
          >
            <UIcon :name="item.icon" class="size-4 shrink-0" aria-hidden="true" />
            {{ item.label }}
          </NuxtLink>
          <NuxtLink
            :to="{ path: '/patient/notifications', query: { clinic: clinic.clinicId } }"
            :aria-current="isActive('notifications') ? 'page' : undefined"
            class="flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold"
            :class="
              isActive('notifications')
                ? 'bg-clinic-soft text-clinic-dark'
                : 'text-muted hover:bg-elevated'
            "
          >
            <UIcon name="i-portal-bell" class="size-4 shrink-0" aria-hidden="true" />
            Inbox
          </NuxtLink>
        </nav>
      </div>
    </header>
    <div id="patient-content" tabindex="-1"><slot /></div>
  </div>
</template>
