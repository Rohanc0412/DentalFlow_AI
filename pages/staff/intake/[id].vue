<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'staff', layout: 'staff' })
useHead({ title: 'Intake review | DentalFlow AI' })
const clinic = useSchedulingClinic('staff')
const route = useRoute()
const id = computed(() => String(route.params.id))
const detailKey = computed(() => clinic.value?.clinicId + '/' + id.value)
</script>

<template>
  <IntakeDetail v-if="clinic" :id="id" :key="detailKey" :clinic="clinic" />
</template>
