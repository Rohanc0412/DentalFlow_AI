<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff', layout: 'staff' })
useHead({ title: 'Clinic knowledge | DentalFlow AI' })
const clinic = useSchedulingClinic('staff')
</script>

<template>
  <KnowledgeDocumentManager
    v-if="clinic"
    :key="clinic.clinicId"
    :clinic-id="clinic.clinicId"
    :clinic-name="clinic.clinicName"
    role="staff"
  />
</template>
