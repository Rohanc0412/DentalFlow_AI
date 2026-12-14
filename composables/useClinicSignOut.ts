export function useClinicSignOut() {
  const viewer = useClinicViewer()
  const signingOut = ref(false)
  const error = ref('')

  async function signOut() {
    if (signingOut.value) return

    signingOut.value = true
    error.value = ''
    try {
      await $fetch('/api/auth/logout', { method: 'POST' })
      viewer.value = null
      await navigateTo('/login', { replace: true })
    } catch {
      error.value = 'Sign out could not be completed. Please try again.'
    } finally {
      signingOut.value = false
    }
  }

  return { signingOut, error, signOut }
}
