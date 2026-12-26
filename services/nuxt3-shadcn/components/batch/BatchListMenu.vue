<script setup lang="ts">
/**
 * The three dots of one batch in the batch list, on its card and in its row.
 * Deleting sits in here so that it takes two taps and a question, and is not
 * next to the finger that opens a batch.
 */
import { computed, onMounted } from 'vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Batch } from '@/composables/useBatches'
import { batchIdentity } from '@/composables/useBatchLabel'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { tx } from '@/lib/translate'

// The menu itself draws nothing, so a class from outside goes on the button.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ batch: Batch }>()
defineEmits<{ 'brew-again': []; delete: [] }>()

const name = computed(() => batchIdentity(props.batch) ?? tx('Batch'))
// Everything in it changes something, so a viewer gets no menu.
const { canWrite, load } = useCurrentUser()
onMounted(() => { load() })
</script>

<template>
  <DropdownMenu v-if="canWrite">
    <DropdownMenuTrigger as-child>
      <Button :aria-label="`Actions: ${name}`" variant="ghost" size="icon" class="shrink-0" v-bind="$attrs" data-testid="batch-menu">
        <Icon name="mdi:dots-vertical" class="h-5 w-5" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <!-- From what was brewed, so not while it is only planned. -->
      <template v-if="batch.status !== 'planning'">
        <DropdownMenuItem data-testid="batch-menu-brew-again" @click="$emit('brew-again')">
          <Icon name="mdi:refresh" class="mr-2 h-4 w-4" />
          Brew again
        </DropdownMenuItem>
        <DropdownMenuSeparator />
      </template>
      <DropdownMenuItem
        class="text-destructive focus:text-destructive" data-testid="batch-menu-delete" @click="$emit('delete')">
        <Icon name="mdi:delete" class="mr-2 h-4 w-4" />
        Delete Batch
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
