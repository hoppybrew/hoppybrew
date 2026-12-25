<template>
  <AlertDialog :open="!!found" @update:open="(open: boolean) => { if (!open) emit('close') }">
    <AlertDialogContent v-if="found" class="max-h-[90dvh] overflow-y-auto">
      <AlertDialogHeader>
        <AlertDialogTitle>Restore this backup?</AlertDialogTitle>
        <AlertDialogDescription>
          {{ tx('Made on {0} with HoppyBrew {1}. The file is complete.', [day, found.app_version]) }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <table class="w-full text-sm tabular-nums" data-testid="restore-counts">
        <thead class="text-xs text-muted-foreground">
          <tr>
            <th class="py-1"><span class="sr-only">What</span></th>
            <th class="py-1 text-right font-medium">In the backup</th>
            <th v-if="!fresh" class="py-1 text-right font-medium">Now</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key" class="border-t border-border">
            <th scope="row" class="py-1.5 text-left font-normal">{{ row.label }}</th>
            <td class="py-1.5 text-right">{{ row.then }}</td>
            <td v-if="!fresh" class="py-1.5 text-right">{{ row.now }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="!fresh" class="rounded-md border border-warn p-3 text-sm" data-testid="restore-warning">
        <p class="font-medium text-warn-text">{{ tx('What you added after {0} goes away.', [day]) }}</p>
        <p>HoppyBrew keeps a copy of today's data for 7 days, so you can undo this.</p>
      </div>
      <p v-if="fresh" class="text-sm font-medium" data-testid="restore-sign-in">
        {{ tx('Sign in afterwards as {0}, with the password from then.', [found.admins.join(', ')]) }}
      </p>
      <p v-else-if="!found.you_stay" class="text-sm font-medium" data-testid="restore-sign-in">
        {{ tx('Your account is not an administrator in this backup. Sign in afterwards as {0}, with the password from then.', [found.admins.join(', ')]) }}
      </p>
      <p v-if="!fresh && !found.product_pictures" class="text-sm text-muted-foreground" data-testid="restore-no-pictures">
        The pictures of shop products are not in this backup. The ones you have stay.
      </p>
      <div v-if="!fresh" class="flex items-center space-x-2">
        <input
          id="restore-sure" v-model="sure" type="checkbox"
          class="h-4 w-4 rounded pointer-coarse:h-5 pointer-coarse:w-5" data-testid="restore-sure"
        >
        <Label for="restore-sure" class="pointer-coarse:py-3.5">Replace everything in HoppyBrew with this backup</Label>
      </div>
      <p v-if="error" class="text-sm text-destructive" role="alert" data-testid="restore-error">{{ error }}</p>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="restoring">Cancel</AlertDialogCancel>
        <Button
          :variant="fresh ? 'default' : 'destructive'" :disabled="(!sure && !fresh) || restoring" data-testid="restore-confirm" @click="emit('confirm')"
        >
          {{ restoring ? 'Restoring…' : 'Restore backup' }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>

<script setup lang="ts">
/** What is in the chosen backup beside what is here now, before anything changes. */
import { computed, ref, watch } from 'vue'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import type { BackupContents, BackupCount } from '@/composables/useBackup'
import { formatDate } from '~/lib/dates'
import { tx, uiLocale } from '@/lib/translate'

const props = defineProps<{
  /** The checked file; null while there is none, and the dialog is closed. */
  found: BackupContents | null
  restoring: boolean
  /** On the welcome page: there is nothing yet that could be replaced. */
  fresh?: boolean
  /** Why a restore was refused. */
  error?: string
}>()
const emit = defineEmits<{ close: []; confirm: [] }>()

const sure = ref(false)
watch(() => props.found, () => { sure.value = false })

const day = computed(() => formatDate(props.found?.created_at))
const LABELS: Record<BackupCount, () => string> = {
  recipes: () => tx('Recipes'),
  batches: () => tx('Batches'),
  readings: () => tx('Readings'),
  orders: () => tx('Orders'),
  tastings: () => tx('Tastings'),
}
const count = (value: number | undefined) => (value ?? 0).toLocaleString(uiLocale())
const rows = computed(() =>
  (Object.keys(LABELS) as BackupCount[]).map((key) => ({
    key,
    label: LABELS[key](),
    then: count(props.found?.contents[key]),
    now: count(props.found?.now[key]),
  }))
)
</script>
