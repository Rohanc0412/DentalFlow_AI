<script setup lang="ts">
defineProps<{ title: string }>()
const interactive = ref(false)
onMounted(() => {
  interactive.value = true
})
</script>

<template>
  <main class="grid min-h-screen place-items-center bg-elevated px-5 py-10">
    <section
      class="w-full max-w-md rounded-2xl border border-default bg-default p-6 shadow-sm sm:p-9"
      aria-labelledby="auth-title"
    >
      <NuxtLink to="/" class="text-sm font-semibold text-primary">DentalFlow AI</NuxtLink>
      <h1 id="auth-title" class="mt-3 text-3xl font-semibold tracking-tight">{{ title }}</h1>
      <fieldset :disabled="!interactive" class="mt-6 min-w-0">
        <slot />
      </fieldset>
      <p class="mt-6 border-t border-default pt-4 text-sm text-muted">
        Fictional demo. Use synthetic information only. For demonstration use.
      </p>
    </section>
  </main>
</template>
