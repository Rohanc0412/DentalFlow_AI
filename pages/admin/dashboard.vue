<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'admin' })
</script>

<template>
  <ClinicDashboard role="admin" />
</template>
