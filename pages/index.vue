<script setup lang="ts">
import dashboardPreview from '~/docs/assets/screenshots/staff-dashboard.jpg'

useHead({
  title: 'DentalFlow AI',
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})

const features = [
  {
    icon: 'i-portal-calendar',
    title: 'Appointment scheduling',
    description: 'Find open times and manage visits in the clinic’s time zone.',
  },
  {
    icon: 'i-portal-clipboard',
    title: 'Digital intake',
    description: 'Complete, save, and submit intake before a visit.',
  },
  {
    icon: 'i-portal-file',
    title: 'Document review',
    description: 'Upload private documents and let clinic staff verify extracted information.',
  },
  {
    icon: 'i-portal-message',
    title: 'Patient assistance',
    description: 'Ask administrative questions and see the clinic policies behind each answer.',
  },
  {
    icon: 'i-portal-chart',
    title: 'Clinic operations',
    description: 'Review the schedule, work queue, and clinic activity in one workspace.',
  },
]
</script>

<template>
  <div class="min-h-screen bg-default">
    <header class="border-b border-default bg-default">
      <nav
        aria-label="Main navigation"
        class="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-8"
      >
        <BrandLink />
        <div class="flex items-center gap-2 sm:gap-4">
          <a href="#features" class="hidden rounded text-sm font-semibold text-muted sm:inline">
            Features
          </a>
          <UButton to="/login" color="neutral" variant="outline">Sign in</UButton>
        </div>
      </nav>
    </header>
    <main>
      <section class="border-b border-default bg-clinic-canvas">
        <div
          class="mx-auto grid max-w-7xl items-center gap-9 px-4 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.95fr_1.15fr] lg:gap-12 lg:py-20"
        >
          <div>
            <p class="text-sm font-semibold text-clinic-dark">Dental practice management demo</p>
            <h1
              class="mt-3 text-4xl leading-none font-bold tracking-tight text-clinic-ink sm:text-5xl"
            >
              DentalFlow AI
            </h1>
            <p class="mt-5 max-w-lg text-xl leading-snug font-semibold text-clinic-ink sm:text-2xl">
              A clearer path from booking to clinic follow-up.
            </p>
            <p class="mt-3 max-w-lg leading-relaxed text-muted">
              Patients can book visits, submit intake, and ask about clinic policies. Staff can
              coordinate schedules, review documents, and track daily work.
            </p>
            <div class="mt-6 flex flex-wrap items-center gap-3">
              <UButton to="/login" size="lg" trailing-icon="i-portal-arrow">Sign in</UButton>
              <UButton to="/register" size="lg" color="neutral" variant="outline">
                Register as a patient
              </UButton>
            </div>
            <p class="mt-6 flex items-start gap-2 text-sm text-muted">
              <UIcon
                name="i-portal-shield"
                class="mt-0.5 size-4 shrink-0 text-clinic-dark"
                aria-hidden="true"
              />
              <span
                >Synthetic patient data only. For demonstration use. Clinical use is
                prohibited.</span
              >
            </p>
          </div>
          <figure
            class="min-w-0 overflow-hidden rounded-2xl border border-default bg-default shadow-lg shadow-slate-900/10"
          >
            <figcaption
              class="flex items-center gap-2 border-b border-default bg-default px-4 py-2.5 text-sm font-semibold"
            >
              <UIcon name="i-portal-chart" class="size-4 text-clinic-dark" aria-hidden="true" />
              Staff workspace preview
            </figcaption>
            <img
              :src="dashboardPreview"
              alt="DentalFlow AI staff dashboard showing a fictional clinic’s schedule and operational metrics"
              width="1440"
              height="1000"
              class="block h-auto w-full"
            />
          </figure>
        </div>
      </section>
      <section id="features" class="mx-auto max-w-7xl scroll-mt-4 px-4 py-11 sm:px-8 sm:py-14">
        <h2 class="page-title">Patient and clinic workflows</h2>
        <div class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <article v-for="feature in features" :key="feature.title" class="surface p-4 sm:p-5">
            <span class="icon-tile"
              ><UIcon :name="feature.icon" class="size-5" aria-hidden="true"
            /></span>
            <h3 class="mt-4 text-base font-bold">{{ feature.title }}</h3>
            <p class="mt-1 text-sm leading-relaxed text-muted">{{ feature.description }}</p>
          </article>
        </div>
      </section>
    </main>
    <footer class="border-t border-default bg-clinic-canvas">
      <div
        class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-8"
      >
        <p class="font-semibold">DentalFlow AI</p>
        <p class="text-sm text-muted">Fictional clinic operations portfolio project</p>
      </div>
    </footer>
  </div>
</template>
