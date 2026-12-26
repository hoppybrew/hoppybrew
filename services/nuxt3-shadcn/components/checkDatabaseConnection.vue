<template>
  <!--
    Nothing while the server answers: "Connected" on every page told nobody
    anything. Only a failed check speaks, and only when the app-wide notice
    (#433) does not: that one knows *why* the API is silent and says it at the
    top of the page. What is left for this line is a server that answers with
    an error, for example because its database is down.
    Compact (the folded sidebar rail): the dot alone, its word in the tooltip
    and for a screen reader.
  -->
  <div
    v-if="failed && !apiNotice.showing.value"
    class="flex items-center gap-2 px-3 py-2 text-sm"
    :class="compact ? 'justify-center px-0' : ''"
    role="status"
    :title="compact ? 'Disconnected' : undefined"
    :aria-label="compact ? 'Disconnected' : undefined"
    data-testid="connection-lost"
  >
    <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-bad" aria-hidden="true" />
    <span v-if="!compact">Disconnected</span>
    <span v-if="!compact" class="text-destructive">{{ errorMessage }}</span>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { onRefused } from '@/composables/useApi'
import { useHealth } from '@/composables/useHealth'
import { tx } from '@/lib/translate'

defineProps({
  /** Dot only, for the folded sidebar rail. */
  compact: { type: Boolean, default: false },
})

const MAX_RETRIES = 3
const POLL_INTERVAL_MS = 30000 // 30 seconds

const { pingHealth } = useHealth()
// Whether the app-wide banner is already explaining the silence (#433).
const apiNotice = useApiNotice()
const failed = ref(false)
const errorMessage = ref('')
const pollInterval = ref(null)
const retryCount = ref(0)

// Define a method to check the database connection status
const checkDatabaseConnection = async () => {
  try {
    await pingHealth().catch(
      onRefused((error) => {
        throw new Error(`Health check failed with status: ${error.status}`)
      })
    )

    failed.value = false
    errorMessage.value = ''
    retryCount.value = 0
  } catch (error) {
    console.error('Connection check error:', error)
    failed.value = true

    retryCount.value++
    if (retryCount.value >= MAX_RETRIES) {
      errorMessage.value = tx('Connection failed after multiple retries')
    } else {
      errorMessage.value = tx('Connection error (retry {0}/{1})', [retryCount.value, MAX_RETRIES])
    }
  }
}

onMounted(() => {
  // Initial check
  checkDatabaseConnection()

  // Poll every 30 seconds
  pollInterval.value = setInterval(checkDatabaseConnection, POLL_INTERVAL_MS)
})

onUnmounted(() => {
  // Clean up interval on component unmount
  if (pollInterval.value) {
    clearInterval(pollInterval.value)
  }
})
</script>
