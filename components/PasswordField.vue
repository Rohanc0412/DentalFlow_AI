<script setup lang="ts">
defineProps<{ autocomplete: 'current-password' | 'new-password' }>()
const value = defineModel<string>({ required: true })
const visible = ref(false)

function toggleVisibility() {
  visible.value = !visible.value
}
</script>

<template>
  <UFormField label="Password" name="password" required>
    <div class="flex gap-2">
      <UInput
        v-model="value"
        name="password"
        :type="visible ? 'text' : 'password'"
        :autocomplete="autocomplete"
        :maxlength="72"
        class="min-w-0 flex-1"
        required
      />
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :aria-pressed="visible"
        @click="toggleVisibility"
      >
        {{ visible ? 'Hide' : 'Show' }}
      </UButton>
    </div>
  </UFormField>
</template>
