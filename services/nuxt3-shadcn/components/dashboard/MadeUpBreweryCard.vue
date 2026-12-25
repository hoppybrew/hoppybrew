<template>
  <Card data-testid="made-up-brewery" class="border-primary/30 bg-primary/5">
    <CardContent class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="space-y-1 text-sm">
        <p class="font-medium">You are looking around in a made-up brewery</p>
        <p class="text-muted-foreground">
          Its recipes and batches are marked [Demo]. Try anything you like. Remove it when you want to start your own.
        </p>
        <p v-if="error" class="text-destructive" role="alert">{{ error }}</p>
      </div>
      <Button variant="outline" class="h-11 shrink-0 sm:h-10" data-testid="made-up-brewery-remove" @click="ask = true">
        Remove the made-up brewery
      </Button>
    </CardContent>
    <AlertDialog :open="ask" @update:open="(open: boolean) => { if (!open && !removing) ask = false }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove the made-up brewery?</AlertDialogTitle>
          <AlertDialogDescription>
            Everything marked [Demo] goes away, also what you changed in it. What you made yourself stays.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="removing">Cancel</AlertDialogCancel>
          <Button :disabled="removing" data-testid="made-up-brewery-confirm" @click="remove">
            {{ removing ? 'Removing…' : 'Remove' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Card>
</template>

<script setup lang="ts">
/** On the dashboard while the demo data is there (`seeds/demo.py`): the way out. */
import { ref } from 'vue'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useSetup } from '@/composables/useSetup'
import { errorMessage } from '@/lib/errors'
import { tx } from '@/lib/translate'

const emit = defineEmits<{ removed: [] }>()
const { removeDemo } = useSetup()

const ask = ref(false)
const removing = ref(false)
const error = ref('')

async function remove() {
  removing.value = true
  error.value = ''
  try {
    await removeDemo()
    emit('removed')
  } catch (e) {
    error.value = errorMessage(e, tx('The made-up brewery could not be removed.'))
  } finally {
    removing.value = false
    ask.value = false
  }
}
</script>
