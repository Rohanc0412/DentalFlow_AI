<script setup lang="ts">
import { invitationSchema } from '~/shared/auth.schema'

const props = defineProps<{ clinicId: string }>()
const invitation = reactive<{ email: string; role: 'staff' | 'admin' }>({
  email: '',
  role: 'staff',
})
const { pending, error, submit } = useAuthForm()
const invitationLink = ref('')
const requestUrl = useRequestURL()

function createInvitation() {
  invitationLink.value = ''
  return submit(invitationSchema, invitation, async (body) => {
    const { invitationId } = await $fetch(`/api/clinics/${props.clinicId}/invitations`, {
      method: 'POST',
      body,
    })
    const url = new URL('/accept-invitation', requestUrl)
    url.searchParams.set('invitation', invitationId)
    invitationLink.value = url.href
  })
}
</script>

<template>
  <section
    aria-labelledby="invite-heading"
    class="mt-8 max-w-lg rounded-xl border border-default bg-default p-5"
  >
    <h2 id="invite-heading" class="text-xl font-medium">Invite a clinic team member</h2>
    <p class="mt-2 text-sm text-muted">
      Share the generated link with the recipient. It expires after three days.
    </p>
    <form class="mt-5 space-y-4" @submit.prevent="createInvitation">
      <UFormField label="Recipient email" name="email" required>
        <UInput
          v-model="invitation.email"
          name="email"
          type="email"
          maxlength="254"
          class="w-full"
          required
        />
      </UFormField>
      <div class="space-y-1">
        <label for="invitation-role" class="text-sm font-medium">Role</label>
        <select
          id="invitation-role"
          v-model="invitation.role"
          class="w-full rounded-md border border-default bg-default px-3 py-2 text-sm"
        >
          <option value="staff">Staff</option>
          <option value="admin">Administrator</option>
        </select>
      </div>
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <UButton type="submit" :disabled="pending" :aria-busy="pending">
        {{ pending ? 'Creating…' : 'Create invitation' }}
      </UButton>
    </form>
    <div v-if="invitationLink" class="mt-4" role="status">
      <label for="invitation-link" class="text-sm font-medium">Invitation link</label>
      <UInput
        id="invitation-link"
        :value="invitationLink"
        readonly
        class="mt-1 w-full rounded-md border border-default px-3 py-2 text-sm"
      />
    </div>
  </section>
</template>
