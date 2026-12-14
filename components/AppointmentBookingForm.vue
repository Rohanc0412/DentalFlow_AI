<script setup lang="ts">
import type {
  Appointment,
  AppointmentSlot,
  SchedulingProvider,
  SchedulingService,
} from '~/shared/appointment'
import { bookingSchema, rescheduleSchema, slotQuerySchema } from '~/shared/appointment.schema'
import { clinicDate, formatClinicTime } from '~/shared/clinic-time'

const props = defineProps<{ clinicId: string; staff?: boolean; appointment?: Appointment }>()
const emit = defineEmits<{ saved: [] }>()
const query = { clinicId: props.clinicId }
const context = useFetch('/api/appointments/context', { query, server: false })
const services = useFetch<SchedulingService[]>('/api/services', { query, server: false })
const providers = useFetch<SchedulingProvider[]>('/api/providers', { query, server: false })
const eligibleProviders = computed(() =>
  providers.data.value?.filter((provider) => provider.bookable),
)
const activeServices = computed(() => services.data.value?.filter((service) => service.active))
const timezone = computed(() => context.data.value?.timezone ?? '')
const today = computed(() => (timezone.value ? clinicDate(new Date(), timezone.value) : ''))
const contextError = computed(
  () => context.error.value || services.error.value || providers.error.value,
)

const patientSearch = ref('')
const patientId = ref('')
const patients = useFetch<{ id: string; name: string }[]>('/api/appointments/patients', {
  query: computed(() => ({ ...query, search: patientSearch.value })),
  server: false,
  immediate: Boolean(props.staff && !props.appointment),
  watch: false,
})

const serviceId = ref(props.appointment?.serviceId ?? '')
const providerId = ref(props.appointment?.providerId ?? '')
const date = ref('')
const startsAt = ref('')
const slots = ref<AppointmentSlot[]>([])
const searched = ref(false)
const confirmation = ref('')
const slotsPending = ref(false)
const slotError = ref('')
let slotsRequest: AbortController | undefined
const { pending, error, submit } = useAuthForm()
const formReady = ref(false)

onMounted(() => {
  formReady.value = true
})
onScopeDispose(() => slotsRequest?.abort())
watch(
  timezone,
  (zone) => {
    if (!zone || date.value) return
    date.value = props.appointment ? clinicDate(props.appointment.startsAt, zone) : today.value
  },
  { immediate: true },
)

const serviceName = computed(
  () =>
    props.appointment?.serviceName ||
    services.data.value?.find((service) => service.id === serviceId.value)?.name,
)
const providerName = computed(
  () =>
    props.appointment?.providerName ||
    providers.data.value?.find((provider) => provider.id === providerId.value)?.name,
)
const selectedSlot = computed(() => slots.value.find((slot) => slot.startsAt === startsAt.value))

watch([serviceId, providerId, date], () => {
  slotsRequest?.abort()
  slotsPending.value = false
  searched.value = false
  slots.value = []
  startsAt.value = ''
  slotError.value = ''
  confirmation.value = ''
  error.value = ''
})

async function loadSlots() {
  const result = slotQuerySchema.safeParse({
    ...query,
    serviceId: serviceId.value,
    providerId: providerId.value,
    date: date.value,
    appointmentId: props.appointment?.id,
  })
  if (!result.success) {
    slotError.value = 'Choose a service, provider, and valid date.'
    return
  }
  slotsRequest?.abort()
  const controller = new AbortController()
  slotsRequest = controller
  slotsPending.value = true
  slotError.value = ''
  searched.value = false
  startsAt.value = ''
  slots.value = []
  confirmation.value = ''
  try {
    const results = await $fetch<AppointmentSlot[]>('/api/appointments/slots', {
      query: result.data,
      signal: controller.signal,
      timeout: 8_000,
    })
    if (!controller.signal.aborted) {
      slots.value = results
      searched.value = true
    }
  } catch {
    if (!controller.signal.aborted)
      slotError.value = 'Could not load times. Check the selection and try again.'
  } finally {
    if (slotsRequest === controller) slotsPending.value = false
  }
}

async function confirm() {
  const slot = selectedSlot.value
  if (!slot) return
  const when = formatClinicTime(slot.startsAt, timezone.value)
  error.value = ''
  confirmation.value = ''

  async function save(write: () => Promise<unknown>) {
    try {
      await write()
    } catch (cause) {
      if (cause && typeof cause === 'object' && 'statusCode' in cause && cause.statusCode === 409) {
        await loadSlots()
        error.value = 'The schedule changed. Choose another time from the refreshed list.'
        return
      }
      throw cause
    }
    confirmation.value = props.appointment
      ? `Appointment moved to ${when}.`
      : `Appointment booked for ${when}.`
    startsAt.value = ''
    searched.value = false
    slots.value = []
    emit('saved')
  }

  if (props.appointment) {
    const id = props.appointment.id
    await submit(rescheduleSchema, { ...query, startsAt: slot.startsAt }, (body) =>
      save(() => $fetch('/api/appointments/' + id, { method: 'PATCH', body })),
    )
  } else {
    await submit(
      bookingSchema,
      {
        ...query,
        serviceId: serviceId.value,
        providerId: providerId.value,
        startsAt: slot.startsAt,
        patientId: props.staff ? patientId.value : undefined,
      },
      (body) => save(() => $fetch('/api/appointments', { method: 'POST', body })),
    )
  }
}
</script>

<template>
  <section class="surface space-y-5 p-4 sm:p-6">
    <p v-if="contextError" role="alert" class="text-error">
      Scheduling details could not be loaded.
    </p>
    <p v-else-if="!timezone" role="status" class="text-muted">Loading scheduling details…</p>
    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3">
        <h2 class="section-title">
          {{ appointment ? 'Choose a new time' : 'Choose your visit details' }}
        </h2>
        <p
          class="inline-flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1 text-xs font-medium text-muted"
        >
          <UIcon name="i-portal-clock" class="size-4 text-primary" aria-hidden="true" />
          Clinic time zone {{ timezone }}
        </p>
      </div>
      <div v-if="staff && !appointment" class="space-y-2">
        <UFormField label="Search patients" name="patient-search">
          <div class="flex flex-wrap gap-2">
            <UInput id="patient-search" v-model="patientSearch" maxlength="80" />
            <UButton
              type="button"
              variant="outline"
              :disabled="patients.pending.value"
              :aria-busy="patients.pending.value"
              @click="patients.refresh()"
            >
              {{ patients.pending.value ? 'Finding patients…' : 'Find patients' }}
            </UButton>
          </div>
        </UFormField>
        <label class="grid gap-1 text-sm font-medium">
          Patient
          <select
            v-model="patientId"
            class="w-full rounded-md border border-default bg-default p-2"
          >
            <option value="" disabled>Choose a patient</option>
            <option v-for="patient in patients.data.value" :key="patient.id" :value="patient.id">
              {{ patient.name }}
            </option>
          </select>
        </label>
        <p v-if="patients.error.value" role="alert" class="text-error">
          Patient search is unavailable.
        </p>
        <p v-else-if="patients.data.value?.length === 0" class="text-muted">No patients match.</p>
      </div>
      <form class="space-y-4" @submit.prevent="loadSlots">
        <div v-if="!appointment" class="grid gap-4 sm:grid-cols-2">
          <label class="grid gap-1 text-sm font-medium">
            Dental service
            <select
              v-model="serviceId"
              required
              class="w-full rounded-md border border-default bg-default p-2"
            >
              <option value="" disabled>Choose a service</option>
              <option v-for="service in activeServices" :key="service.id" :value="service.id">
                {{ service.name }} ({{ service.durationMinutes }} min)
              </option>
            </select>
          </label>
          <label class="grid gap-1 text-sm font-medium">
            Provider
            <select
              v-model="providerId"
              required
              class="w-full rounded-md border border-default bg-default p-2"
            >
              <option value="" disabled>Choose a provider</option>
              <option v-for="provider in eligibleProviders" :key="provider.id" :value="provider.id">
                {{ provider.name }} · {{ provider.specialization }}
              </option>
            </select>
          </label>
          <p
            v-if="activeServices?.length === 0 || eligibleProviders?.length === 0"
            class="text-muted sm:col-span-2"
          >
            This clinic has no bookable services or provider hours right now.
          </p>
        </div>
        <p v-else class="font-medium">{{ serviceName }} · {{ providerName }}</p>
        <label class="grid max-w-xs gap-1.5 text-sm font-semibold">
          Appointment date
          <input
            v-model="date"
            type="date"
            required
            :min="today"
            max="2100-12-31"
            class="w-full rounded-md border border-default bg-default p-2"
          />
        </label>
        <UButton
          type="submit"
          :disabled="!formReady || pending || slotsPending"
          :aria-busy="slotsPending"
        >
          {{ slotsPending ? 'Finding times…' : 'Find times' }}
        </UButton>
      </form>

      <p v-if="slotError" role="alert" class="text-error">{{ slotError }}</p>
      <p v-else-if="searched && !slots.length" role="status" class="empty-panel">
        No times are available. Try another date or provider.
      </p>
      <fieldset
        v-if="slots.length"
        :disabled="pending"
        class="space-y-2 border-t border-default pt-2"
      >
        <legend class="section-title">Available times</legend>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label
            v-for="slot in slots"
            :key="slot.startsAt"
            class="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-default bg-default px-2.5 py-2 text-sm font-medium hover:border-clinic-accent has-checked:border-clinic-accent has-checked:bg-clinic-soft has-checked:text-clinic-dark"
          >
            <input v-model="startsAt" type="radio" name="appointment-slot" :value="slot.startsAt" />
            {{ formatClinicTime(slot.startsAt, timezone, false) }}
          </label>
        </div>
      </fieldset>

      <div v-if="selectedSlot" class="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-4">
        <h2 class="section-title">Review appointment</h2>
        <p>{{ serviceName }} with {{ providerName }}</p>
        <p>
          {{ formatClinicTime(selectedSlot.startsAt, timezone) }} to
          {{ formatClinicTime(selectedSlot.endsAt, timezone, false) }}
        </p>
        <UButton
          type="button"
          :aria-busy="pending"
          :disabled="pending || (staff && !appointment && !patientId)"
          @click="confirm"
        >
          {{
            pending ? 'Saving appointment…' : appointment ? 'Confirm reschedule' : 'Confirm booking'
          }}
        </UButton>
      </div>
      <p v-if="confirmation" role="status" class="font-medium text-success">{{ confirmation }}</p>
      <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    </template>
  </section>
</template>
