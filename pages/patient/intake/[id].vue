<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'Patient intake | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
const route = useRoute()
const id = computed(() => String(route.params.id))
const detailKey = computed(() => clinic.value?.clinicId + '/' + id.value)
</script>

<template>
  <IntakeDetail v-if="clinic" :id="id" :key="detailKey" :clinic="clinic" />
</template>
