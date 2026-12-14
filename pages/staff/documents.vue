<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff', layout: 'staff' })
useHead({ title: 'Documents | DentalFlow AI' })
const clinic = useSchedulingClinic('staff')
</script>

<template>
  <DocumentPortal v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
