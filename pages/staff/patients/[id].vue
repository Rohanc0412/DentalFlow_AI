<script setup lang="ts">
import { appointmentIdSchema } from '~/shared/appointment.schema'

definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff', layout: 'staff' })
const clinic = useSchedulingClinic('staff')
const route = useRoute()
const patient = computed(() => appointmentIdSchema.safeParse(route.params))
</script>

<template>
  <StaffPatientDetail
    v-if="clinic && patient.success"
    :key="clinic.clinicId + '/' + patient.data.id"
    :clinic="clinic"
    :patient-id="patient.data.id"
  />
  <p v-else class="p-8 text-error" role="alert">This patient profile is unavailable.</p>
</template>
