<script setup lang="ts">
/**
 * The line a recorded step shows: what was done and when, the way to correct
 * the time, and the way to take the record back. Shared by the step cards of
 * the must day and of what follows fermentation.
 *
 * The time matters after the fact (#109): two steps written down in the same
 * evening get the same moment, and the wait, its task and the warning about
 * sweetening too early all count from it.
 */
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { fromLocalInput, toLocalInput } from '@/composables/batchAnnotations'
import { formatStepMoment } from '@/lib/batchSteps'

const props = defineProps<{
  /** "Must ready", "Treated", "Pitched". */
  label: string
  /** When the step was done, as the API gives it. */
  doneAt: string | null
  busy?: boolean
  readOnly?: boolean
  testId: string
}>()

const emit = defineEmits<{
  undo: []
  /** The step was done at another moment (ISO, UTC). */
  'change-time': [doneAt: string]
}>()

const when = computed(() => formatStepMoment(props.doneAt))

const editing = ref(false)
const typed = ref('')
const latest = ref('')
function edit() {
  typed.value = toLocalInput(props.doneAt)
  latest.value = toLocalInput(Date.now())
  editing.value = true
}
const problem = computed(() => {
  const at = fromLocalInput(typed.value)
  if (!at) return 'empty'
  return new Date(at).getTime() > Date.now() ? 'future' : null
})
function save() {
  const at = fromLocalInput(typed.value)
  if (!at || problem.value) return
  editing.value = false
  // The box has no seconds: an untouched one is no change.
  if (typed.value !== toLocalInput(props.doneAt)) emit('change-time', at)
}
</script>

<template>
  <div
    class="rounded-lg border border-good/40 bg-good/10 p-3"
    :data-testid="`${testId}-done`"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="flex items-center gap-2 text-sm font-medium text-good">
        <Icon name="mdi:check-circle" class="h-5 w-5 shrink-0" />
        <span>{{ label }}<template v-if="when"> · {{ when }}</template></span>
      </p>
      <div v-if="!readOnly" class="flex flex-wrap items-center">
        <Button
          type="button"
          variant="ghost"
          class="min-h-11 px-3 text-sm"
          :disabled="busy"
          :aria-expanded="editing"
          :data-testid="`${testId}-change-time`"
          @click="editing ? (editing = false) : edit()"
        >
          Change time
        </Button>
        <Button
          type="button"
          variant="ghost"
          class="min-h-11 px-3 text-sm"
          :disabled="busy"
          :data-testid="`${testId}-undo`"
          @click="emit('undo')"
        >
          Undo
        </Button>
      </div>
    </div>
    <form v-if="editing && !readOnly" class="mt-2 flex flex-wrap items-end gap-2" @submit.prevent="save">
      <div class="space-y-1">
        <Label :for="`${testId}-time`" class="text-xs text-muted-foreground">Done at</Label>
        <Input
          :id="`${testId}-time`"
          v-model="typed"
          type="datetime-local"
          class="h-11 text-base"
          :max="latest"
          :aria-invalid="problem !== null"
          :data-testid="`${testId}-time`"
        />
      </div>
      <Button
        type="submit"
        class="min-h-11"
        :disabled="busy || problem !== null"
        :data-testid="`${testId}-time-save`"
      >
        Save
      </Button>
      <p v-if="problem === 'future'" class="w-full text-xs text-destructive" role="alert">
        This time is still to come.
      </p>
    </form>
  </div>
</template>
