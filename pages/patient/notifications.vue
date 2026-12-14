<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'Notifications | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
</script>

<template>
  <PatientNotifications v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
