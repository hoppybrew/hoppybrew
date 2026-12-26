<script setup lang="ts">
/** The profiles the next batch starts with: in the dialog, and on the new-batch form. */
import { comesAlongLabel, type BrewAgain } from '@/lib/brewAgain'

defineProps<{ info: BrewAgain }>()
</script>

<template>
  <dl class="divide-y text-sm" data-testid="brew-again-comes-along">
    <div v-for="item in info.comes_along" :key="item.what" class="flex justify-between gap-4 py-2">
      <dt class="text-muted-foreground">{{ comesAlongLabel(item.what) }}</dt>
      <dd class="min-w-0 break-words text-right font-medium">{{ item.name || 'as last time' }}</dd>
    </div>
    <div v-if="info.profiles.yeast_calc_settings" class="flex justify-between gap-4 py-2">
      <dt class="text-muted-foreground">Yeast settings</dt>
      <dd class="text-right font-medium">as last time</dd>
    </div>
  </dl>
</template>
