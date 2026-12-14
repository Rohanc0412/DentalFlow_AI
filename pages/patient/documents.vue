<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'Documents | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
</script>

<template>
  <DocumentPortal v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
