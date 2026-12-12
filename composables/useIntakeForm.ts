import type { ClinicMembership } from '~/shared/auth.schema'
import { intakeRoute, type IntakeRecord } from '~/shared/intake'
import {
  intakeDraftSchema,
  intakeFieldErrors,
  intakeSaveSchema,
  intakeSubmissionSchema,
  intakeSubmitSchema,
  type IntakeDraft,
} from '~/shared/intake.schema'

export function useIntakeForm(clinic: ClinicMembership, intake: IntakeRecord) {
  const parsed = intakeDraftSchema.safeParse(intake.form_data)
  const form = reactive<IntakeDraft>({
    ...(parsed.success ? parsed.data : {}),
    ...(intake.status === 'changes_requested' ? { accurate: false } : {}),
  })
  const errors = ref<Record<string, string>>({})
  const notice = ref('')
  const currentId = ref(intake.id)
  const revision = ref(intake.revision)
  const { pending, error, submit } = useAuthForm()
  const payload = computed(() =>
    Object.fromEntries(
      Object.entries(form).filter(([, value]) => typeof value !== 'string' || value.trim()),
    ),
  )
  const savedForm = ref(JSON.stringify(payload.value))
  const dirty = computed(() => JSON.stringify(payload.value) !== savedForm.value)

  function validate(keys?: string[]) {
    const issues = intakeFieldErrors(intakeSubmissionSchema.safeParse(payload.value))
    errors.value = keys
      ? Object.fromEntries(Object.entries(issues).filter(([key]) => keys.includes(key)))
      : issues
    return Object.keys(errors.value).length === 0
  }

  async function persist() {
    const { id, revision: savedRevision } = await $fetch<{ id: string; revision: number }>(
      '/api/intake/' + currentId.value,
      {
        method: 'PATCH',
        body: intakeSaveSchema.parse({
          clinicId: clinic.clinicId,
          revision: revision.value,
          form: payload.value,
        }),
      },
    )
    currentId.value = id
    revision.value = savedRevision
    savedForm.value = JSON.stringify(payload.value)
  }

  async function saveDraft() {
    errors.value = intakeFieldErrors(intakeDraftSchema.safeParse(payload.value))
    if (Object.keys(errors.value).length) {
      error.value = 'Check the highlighted fields before saving.'
      return
    }
    await submit(
      intakeSaveSchema,
      { clinicId: clinic.clinicId, revision: revision.value, form: payload.value },
      async () => {
        if (dirty.value || intake.status === 'changes_requested') await persist()
        notice.value = 'Draft saved.'
      },
    )
    if (!error.value && currentId.value !== intake.id) {
      await navigateTo(intakeRoute(clinic, currentId.value), { replace: true })
    }
  }

  async function submitForm() {
    if (
      pending.value ||
      !validate() ||
      !window.confirm('Submit this fictional intake for staff review?')
    )
      return false
    let submitted = false
    await submit(
      intakeSubmitSchema,
      { clinicId: clinic.clinicId, revision: revision.value },
      async (body) => {
        if (dirty.value || intake.status === 'changes_requested') await persist()
        await $fetch('/api/intake/' + currentId.value + '/submit', {
          method: 'POST',
          body: { ...body, revision: revision.value },
        })
        submitted = true
      },
    )
    return submitted
  }

  return { form, errors, currentId, pending, error, notice, validate, saveDraft, submitForm }
}
