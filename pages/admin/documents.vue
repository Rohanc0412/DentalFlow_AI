<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'admin', layout: 'staff' })
useHead({ title: 'Documents | DentalFlow AI' })
const clinic = useSchedulingClinic('admin')
</script>

<template>
  <DocumentPortal v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
