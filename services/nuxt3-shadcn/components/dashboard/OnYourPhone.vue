<template>
  <!-- Not on a phone: it is there already. -->
  <div class="hidden items-center gap-4 border-t pt-ha-sm sm:flex" data-testid="on-your-phone">
    <!-- Black on white in both themes: some cameras read nothing else. -->
    <svg
      v-if="square" :viewBox="`0 0 ${square.size} ${square.size}`" class="h-32 w-32 shrink-0 rounded-md bg-white"
      role="img" :aria-label="address" shape-rendering="crispEdges" data-testid="phone-square"
    >
      <path :d="square.path" />
    </svg>
    <Icon v-else name="lucide:smartphone" class="h-6 w-6 shrink-0 text-muted-foreground" aria-hidden="true" />
    <div class="min-w-0 space-y-1 text-sm">
      <p class="font-medium">Use it on your phone</p>
      <template v-if="square">
        <p>Point the camera at the square. The phone has to be on the same Wi-Fi.</p>
        <p class="break-all font-mono text-xs text-muted-foreground" translate="no">{{ address }}</p>
      </template>
      <p v-else class="text-muted-foreground">
        {{ tx('“localhost” only works on this computer. Open HoppyBrew by the computer’s address in your network instead, such as {0}. Then a square for the phone’s camera is here.', [example]) }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * This page's address as a QR code, for the phone's camera.
 *
 * HoppyBrew runs in a container and cannot know the computer's address in the
 * house; the browser knows it once somebody has used it.
 */
import { computed } from 'vue'
import { encode } from 'uqr'
import { tx } from '@/lib/translate'

const props = defineProps<{ at?: string }>()

const place = new URL(props.at ?? window.location.origin)
const address = place.origin
const example = `http://192.168.1.20${place.port ? `:${place.port}` : ''}`
const onlyHere = /^(localhost|127\..*|\[::1\])$/.test(place.hostname)

const square = computed(() => {
  if (onlyHere) return null
  const { data, size } = encode(address, { ecc: 'M', border: 3 })
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('')
  return { size, path }
})
</script>
