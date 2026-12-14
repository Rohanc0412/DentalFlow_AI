<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'My patient intake | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
</script>

<template>
  <AppointmentBoard v-if="clinic" :key="clinic.clinicId" :clinic="clinic" intake-overview />
</template>
