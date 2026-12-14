<script setup lang="ts">
defineProps<{ title: string }>()
const interactive = ref(false)
onMounted(() => {
  interactive.value = true
})
</script>

<template>
  <main class="grid min-h-screen bg-clinic-canvas lg:grid-cols-[1fr_0.8fr]">
    <div class="grid items-center px-4 py-10 sm:px-8 lg:py-14">
      <section class="surface mx-auto w-full max-w-md p-5 sm:p-8" aria-labelledby="auth-title">
        <BrandLink class="text-clinic-ink" />
        <h1 id="auth-title" class="page-title mt-6">{{ title }}</h1>
        <fieldset :disabled="!interactive" class="mt-6 min-w-0">
          <slot />
        </fieldset>
        <p class="mt-6 border-t border-default pt-4 text-xs leading-relaxed text-muted">
          Fictional demo. Use synthetic information only. For demonstration use.
        </p>
      </section>
    </div>
    <aside class="hidden items-center bg-clinic-sidebar px-12 py-10 text-white lg:flex xl:px-20">
      <div class="max-w-md">
        <span class="icon-tile size-12">
          <UIcon name="i-portal-shield" class="size-6" aria-hidden="true" />
        </span>
        <p class="mt-5 text-3xl leading-tight font-bold tracking-tight">
          Your dental clinic portal
        </p>
        <p class="mt-3 leading-relaxed text-slate-200">
          Sign in to access your appointment, intake, and clinic tools.
        </p>
      </div>
    </aside>
  </main>
</template>
