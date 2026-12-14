<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'admin', layout: 'staff' })
useHead({ title: 'Intake review | DentalFlow AI' })
const clinic = useSchedulingClinic('admin')
</script>

<template>
  <IntakeReviewQueue v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
