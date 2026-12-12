<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient' })
</script>

<template>
  <ClinicDashboard role="patient" />
</template>
