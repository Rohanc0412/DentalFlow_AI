<script setup lang="ts">
import type { Chart as ChartInstance } from 'chart.js'
import { staffLabel } from '~/shared/staff-navigation'

const props = defineProps<{ label: string; values: Record<string, number> }>()
const canvas = useTemplateRef('canvas')
const line = computed(() => props.label.includes('by clinic day'))
const points = computed<[string, number][]>((previous) => {
  const entries = Object.entries(props.values).sort(([a], [b]) => a.localeCompare(b))
  if (!previous || previous.length !== entries.length) return entries
  return entries.every(
    ([label, value], index) => previous[index]?.[0] === label && previous[index]?.[1] === value,
  )
    ? previous
    : entries
})
const populated = computed(() => points.value.some(([, count]) => count > 0))
let chart: ChartInstance | undefined

watchEffect(async (onCleanup) => {
  const element = canvas.value
  const entries = points.value
  const isLine = line.value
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
    type: isLine ? 'line' : 'bar',
    data: {
      labels: entries.map(([label]) => staffLabel(label)),
      datasets: [
        {
          data: entries.map(([, value]) => value),
          backgroundColor: isLine ? 'rgba(13, 148, 136, 0.14)' : '#0d9488',
          borderColor: '#115e59',
          borderWidth: 2,
          borderRadius: 5,
          pointBackgroundColor: '#115e59',
          pointRadius: 3,
          tension: 0.25,
          fill: isLine,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      indexAxis: isLine ? 'x' : 'y',
      scales: isLine
        ? {
            x: { grid: { display: false } },
            y: {
              grid: { color: '#e2e8f0' },
              beginAtZero: true,
              ticks: { precision: 0 },
              title: { display: true, text: 'Appointments' },
            },
          }
        : {
            y: { grid: { display: false } },
            x: {
              grid: { color: '#e2e8f0' },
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
  <section class="surface min-w-0 p-4 sm:p-5">
    <h2 class="section-title">{{ label }}</h2>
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
