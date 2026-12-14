<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff', layout: 'staff' })
useHead({ title: 'Clinic appointments | DentalFlow AI' })
const clinic = useSchedulingClinic('staff')
</script>

<template>
  <AppointmentBoard v-if="clinic" :key="clinic.clinicId" :clinic="clinic" />
</template>
