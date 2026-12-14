<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'admin', layout: 'staff' })
useHead({ title: 'Clinic appointments | DentalFlow AI' })
const clinic = useSchedulingClinic('admin')
</script>

<template>
  <AppointmentBoard v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
