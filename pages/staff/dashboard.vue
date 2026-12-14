<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff', layout: 'staff' })
const clinic = useSchedulingClinic('staff')
</script>

<template>
  <StaffDashboard v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
