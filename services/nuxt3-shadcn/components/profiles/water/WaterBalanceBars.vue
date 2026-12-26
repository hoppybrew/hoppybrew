<script setup lang="ts">
/** Sulfate against chloride, the two that decide how a water tastes in beer. */
import { computed } from 'vue'

const props = defineProps<{
  sulfate: number | string
  chloride: number | string
  /** The longest bar of the page. */
  max: number
}>()

const width = (ppm: number | string) => `${Math.min(100, (Number(ppm) / (props.max || 1)) * 100)}%`
const bars = computed(() => [
  { ion: 'SO₄', width: width(props.sulfate), colour: 'bg-hop' },
  { ion: 'Cl', width: width(props.chloride), colour: 'bg-malt' },
])
</script>

<template>
  <div class="space-y-1.5" aria-hidden="true">
    <div v-for="bar in bars" :key="bar.ion" class="flex items-center gap-2">
      <span class="w-7 text-xs text-muted-foreground">{{ bar.ion }}</span>
      <span class="h-2.5 flex-1 rounded-sm bg-muted"><span class="block h-full rounded-sm" :class="bar.colour" :style="{ width: bar.width }" /></span>
    </div>
  </div>
</template>
