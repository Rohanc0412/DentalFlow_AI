<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff', layout: 'staff' })
const clinic = useSchedulingClinic('staff')
</script>

<template>
  <StaffNotificationFailures v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
