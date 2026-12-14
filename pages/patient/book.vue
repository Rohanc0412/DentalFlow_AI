<script setup lang="ts">
definePageMeta({ middleware: 'clinic-access', clinicRole: 'patient', layout: 'patient' })
useHead({ title: 'Book an appointment | DentalFlow AI' })
const clinic = useSchedulingClinic('patient')
</script>

<template>
  <main v-if="clinic" class="min-h-screen bg-elevated px-4 py-8">
    <div class="mx-auto max-w-3xl">
      <SchedulingHeader :clinic="clinic" title="Book an appointment" />
      <AppointmentBookingForm :key="clinic.clinicId" :clinic-id="clinic.clinicId" />
      <UButton
        :to="{ path: '/patient/appointments', query: { clinic: clinic.clinicId } }"
        variant="link"
        class="mt-4 px-0"
        >View my appointments</UButton
      >
    </div>
  </main>
</template>
