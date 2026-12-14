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

const sections = [
  {
    title: 'Clinic',
    items: [
      { page: 'dashboard', label: 'Overview', icon: 'i-portal-home' },
      { page: 'appointments', label: 'Clinic appointments', icon: 'i-portal-calendar' },
      { page: 'patients', label: 'Patients', icon: 'i-portal-users' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { page: 'intake', label: 'Intake review', icon: 'i-portal-clipboard' },
      { page: 'documents', label: 'Clinic documents', icon: 'i-portal-file' },
      { page: 'work-queue', label: 'Work queue', icon: 'i-portal-queue' },
      { page: 'tasks', label: 'Tasks', icon: 'i-portal-clipboard' },
      { page: 'knowledge', label: 'Knowledge base', icon: 'i-portal-book' },
      { page: 'notifications', label: 'Notifications', icon: 'i-portal-bell' },
    ],
  },
  {
    title: 'Reporting',
    items: [{ page: 'analytics', label: 'Analytics', icon: 'i-portal-chart' }],
  },
]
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
const activeSection = computed(
  () =>
    sections
      .flatMap(({ items }) => items)
      .find(({ page }) => clinic.value && active(staffLocation(clinic.value, page).path))?.label ??
    'Activity history',
)
const { signingOut, error, signOut } = useClinicSignOut()

function active(path: string) {
  return route.path === path || route.path.startsWith(path + '/')
}
</script>

<template>
  <div
    v-if="clinic"
    class="min-h-screen bg-clinic-canvas lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]"
  >
    <aside
      class="bg-clinic-sidebar px-4 py-4 text-white [--focus-color:#5eead4] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto"
    >
      <a href="#clinic-content" class="sr-only focus:not-sr-only">Skip to content</a>
      <div class="flex items-center justify-between gap-3">
        <BrandLink :to="dashboardPath(clinic)" />
        <button
          type="button"
          class="flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-white/30 px-3 text-sm font-semibold hover:bg-white/10 lg:hidden"
          aria-controls="staff-navigation"
          :aria-expanded="mobileOpen"
          :disabled="!interactive"
          @click="mobileOpen = !mobileOpen"
        >
          <UIcon
            :name="mobileOpen ? 'i-portal-close' : 'i-portal-menu'"
            class="size-4"
            aria-hidden="true"
          />
          {{ mobileOpen ? 'Close menu' : 'Menu' }}
        </button>
      </div>
      <p class="mt-2 text-xs text-slate-300">{{ clinic.clinicName }}</p>
      <nav
        id="staff-navigation"
        aria-label="Clinic operations"
        class="mt-5 space-y-4"
        :class="mobileOpen ? 'block' : 'hidden lg:block'"
      >
        <div v-for="group in sections" :key="group.title">
          <p class="px-3 text-xs font-semibold text-slate-300">{{ group.title }}</p>
          <ul class="mt-1 grid gap-0.5">
            <li v-for="item in group.items" :key="item.page">
              <NuxtLink
                :to="staffLocation(clinic, item.page)"
                :aria-current="active(staffLocation(clinic, item.page).path) ? 'page' : undefined"
                class="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
                :class="
                  active(staffLocation(clinic, item.page).path)
                    ? 'bg-clinic-soft font-semibold text-clinic-sidebar'
                    : 'text-slate-100 hover:bg-white/10'
                "
              >
                <UIcon :name="item.icon" class="size-4 shrink-0" aria-hidden="true" />
                {{ item.label }}
              </NuxtLink>
            </li>
          </ul>
        </div>
        <div v-if="clinic.role === 'admin'" class="border-t border-white/20 pt-3">
          <p class="px-3 text-xs font-semibold text-slate-300">Administration</p>
          <NuxtLink
            :to="staffLocation(clinic, 'activity')"
            :aria-current="active(staffLocation(clinic, 'activity').path) ? 'page' : undefined"
            class="mt-1 flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-white/10"
            :class="
              active(staffLocation(clinic, 'activity').path)
                ? 'bg-clinic-soft font-semibold text-clinic-sidebar hover:bg-clinic-soft'
                : 'text-slate-100'
            "
          >
            <UIcon name="i-portal-activity" class="size-4 shrink-0" aria-hidden="true" />
            Activity history
          </NuxtLink>
          <NuxtLink
            :to="{ ...dashboardPath(clinic), hash: '#clinic-settings' }"
            class="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-100 hover:bg-white/10"
          >
            <UIcon name="i-portal-settings" class="size-4 shrink-0" aria-hidden="true" />
            Clinic settings
          </NuxtLink>
        </div>
      </nav>
    </aside>
    <div class="min-w-0">
      <header class="border-b border-default bg-default px-4 py-3 sm:px-7">
        <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <p class="text-sm font-bold text-highlighted">{{ activeSection }}</p>
          <div class="flex flex-wrap items-center gap-3">
            <div class="hidden min-w-0 text-right sm:block">
              <p class="text-sm font-semibold">{{ viewer?.name }}</p>
              <p class="break-all text-xs text-muted">{{ viewer?.email }}</p>
            </div>
            <UButton
              color="neutral"
              variant="outline"
              :disabled="!interactive"
              :loading="signingOut"
              @click="signOut"
              >Sign out</UButton
            >
          </div>
        </div>
        <div
          v-if="viewer && viewer.memberships.length > 1"
          class="mx-auto mt-2 flex max-w-7xl flex-wrap gap-3"
        >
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
        <p v-if="error" role="alert" class="mx-auto mt-2 max-w-7xl text-sm text-error">
          {{ error }}
        </p>
      </header>
      <div id="clinic-content" tabindex="-1"><slot /></div>
    </div>
  </div>
</template>
