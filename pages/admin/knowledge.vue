<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'admin', layout: 'staff' })
useHead({ title: 'Clinic knowledge | DentalFlow AI' })
const clinic = useSchedulingClinic('admin')
</script>

<template>
  <KnowledgeDocumentManager
    v-if="clinic"
    :key="clinic.clinicId"
    :clinic-id="clinic.clinicId"
    :clinic-name="clinic.clinicName"
    role="admin"
  />
</template>
