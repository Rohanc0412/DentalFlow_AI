<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'Clinic assistant | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
</script>

<template>
  <AssistantChat
    v-if="clinic"
    :key="clinic.clinicId"
    :clinic-id="clinic.clinicId"
    :clinic-name="clinic.clinicName"
  />
</template>
