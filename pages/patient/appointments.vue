<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'My appointments | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
</script>

<template>
  <AppointmentBoard v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
