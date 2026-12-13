<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'admin', layout: 'staff' })
const clinic = useSchedulingClinic('admin')
</script>

<template>
  <StaffAnalytics v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
