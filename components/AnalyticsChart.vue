<script setup lang="ts">
import type { Chart as ChartInstance } from 'chart.js'
import { staffLabel } from '~/shared/staff-navigation'

const props = defineProps<{ label: string; values: Record<string, number> }>()
const canvas = useTemplateRef('canvas')
const line = computed(() => props.label.includes('by clinic day'))
const points = computed(() => Object.entries(props.values).sort(([a], [b]) => a.localeCompare(b)))
const populated = computed(() => points.value.some(([, count]) => count > 0))
let chart: ChartInstance | undefined

watchEffect(async (onCleanup) => {
  const element = canvas.value
  const entries = points.value
  if (!element || !entries.length) return
  let cancelled = false
  onCleanup(() => {
    cancelled = true
    chart?.destroy()
    chart = undefined
  })
  const { default: Chart } = await import('chart.js/auto')
  if (cancelled) return
  chart = new Chart(element, {
    type: line.value ? 'line' : 'bar',
    data: {
      labels: entries.map(([label]) => staffLabel(label)),
      datasets: [
        {
          data: entries.map(([, value]) => value),
          backgroundColor: '#0d9488',
          borderColor: '#0f766e',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      indexAxis: line.value ? 'x' : 'y',
      scales: line.value
        ? {
            y: {
              beginAtZero: true,
              ticks: { precision: 0 },
              title: { display: true, text: 'Appointments' },
            },
          }
        : {
            x: {
              beginAtZero: true,
              ticks: { precision: 0 },
              title: { display: true, text: 'Records' },
            },
          },
      plugins: { legend: { display: false } },
    },
  })
})
</script>

<template>
  <section class="min-w-0 rounded-xl border border-default bg-default p-4">
    <h2 class="font-semibold">{{ label }}</h2>
    <p v-if="!populated" class="py-4 text-sm text-muted">No matching records in this range.</p>
    <template v-else>
      <div class="relative mt-4 h-56 min-w-0">
        <canvas ref="canvas" role="img" :aria-label="label"
          >Chart values are available below.</canvas
        >
      </div>
      <details class="mt-3 text-sm">
        <summary class="cursor-pointer text-primary">View chart values</summary>
        <dl class="mt-2 grid gap-1">
          <div v-for="[point, value] in points" :key="point" class="flex justify-between gap-3">
            <dt class="break-all">{{ staffLabel(point) }}</dt>
            <dd class="tabular-nums">{{ value }}</dd>
          </div>
        </dl>
      </details>
    </template>
  </section>
</template>
