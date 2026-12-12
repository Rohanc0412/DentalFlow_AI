<script setup lang="ts">
useHead({
  title: 'DentalFlow AI',
  htmlAttrs: { lang: 'en' },
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})
</script>

<template>
  <main class="grid min-h-screen place-items-center bg-elevated p-6">
    <section class="w-full max-w-xl rounded-xl border border-default bg-default p-8 sm:p-12">
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted sm:text-4xl">
        DentalFlow AI
      </h1>
      <p class="mt-3 text-base text-muted">Access your fictional clinic portal.</p>
      <div class="mt-5 flex flex-wrap gap-3">
        <UButton to="/login">Sign in</UButton>
        <UButton to="/register" color="neutral" variant="outline">Register as a patient</UButton>
      </div>
      <p class="mt-6 border-t border-default pt-4 text-sm text-toned">
        Synthetic patient data only. For demonstration use.
      </p>
    </section>
  </main>
</template>
