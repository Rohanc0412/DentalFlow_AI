<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff' })
</script>

<template>
  <ClinicDashboard role="staff" />
</template>
