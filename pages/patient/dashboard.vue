<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
const clinic = useSchedulingClinic('patient')
</script>

<template>
  <PatientDashboard v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
