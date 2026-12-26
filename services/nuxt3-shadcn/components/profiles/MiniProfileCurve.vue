<script setup lang="ts">
/**
 * A profile's temperature over its time, small enough for a list. All curves
 * of a page share one temperature scale and those of a kind one time scale, so
 * that two rows can be compared by eye. The figures are in the text beside it.
 */
import { computed } from 'vue'
import { buildProfilePoints, type ProfileStep } from '@/composables/profileTemperatureChart'

const props = defineProps<{
  steps: ProfileStep[]
  /** The longest time of the curves beside it. */
  span: number
  low: number
  high: number
}>()

const WIDTH = 160
const HEIGHT = 44
const PAD = 3

const line = computed(() => {
  const x = (t: number) => PAD + (t / (props.span || 1)) * (WIDTH - 2 * PAD)
  const y = (v: number) => PAD + (1 - (v - props.low) / (props.high - props.low || 1)) * (HEIGHT - 2 * PAD)
  return buildProfilePoints(props.steps).map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join('')
})
</script>

<template>
  <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" preserveAspectRatio="none" class="block h-11 w-full" aria-hidden="true">
    <path :d="`M0,${HEIGHT - 0.5}H${WIDTH}`" class="stroke-border" vector-effect="non-scaling-stroke" />
    <path
      v-if="steps.length" :d="line" fill="none" class="stroke-malt" stroke-width="2.5" stroke-linejoin="round"
      stroke-linecap="round" vector-effect="non-scaling-stroke" />
  </svg>
</template>
