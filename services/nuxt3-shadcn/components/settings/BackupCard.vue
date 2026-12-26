<template>
  <Card id="backup" class="scroll-mt-20" data-testid="settings-backup">
    <CardHeader>
      <CardTitle>Backup</CardTitle>
      <CardDescription>
        Everything in one file: recipes, batches, readings, stock, orders, tastings, photos and accounts.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-5">
      <p v-if="loading" class="text-sm text-muted-foreground">Loading…</p>
      <p v-else-if="status && !status.supported" class="text-sm" data-testid="backup-unsupported">
        This HoppyBrew keeps its data in an SQLite file. Copy that file and the uploads folder instead.
      </p>
      <template v-else-if="status">
        <div
          v-if="status.undo"
          class="space-y-3 rounded-md border border-good p-3 text-sm"
          data-testid="backup-undo"
        >
          <p class="font-medium text-good-text">
            <Icon name="lucide:check" class="mr-1 inline h-4 w-4" aria-hidden="true" />{{ restoredText }}
          </p>
          <p>Accounts and passwords are the ones from the backup too.</p>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <Button
              variant="outline" class="h-11 sm:h-10" :disabled="!!busy" data-testid="backup-undo-open"
              @click="askUndo = true"
            >
              <Icon name="lucide:undo-2" class="mr-2 h-4 w-4" aria-hidden="true" />Undo the restore
            </Button>
            <span class="text-muted-foreground">{{ undoUntil }}</span>
          </div>
        </div>

        <p class="text-sm" data-testid="backup-last">{{ lastText }}</p>
        <div v-if="status.product_pictures_size" class="flex items-start space-x-2">
          <input
            id="backup-pictures" v-model="pictures" type="checkbox" aria-describedby="backup-pictures-size"
            class="mt-0.5 h-4 w-4 rounded pointer-coarse:h-5 pointer-coarse:w-5" data-testid="backup-pictures"
          >
          <div class="space-y-1">
            <Label for="backup-pictures">Include pictures of shop products</Label>
            <p id="backup-pictures-size" class="text-xs text-muted-foreground" data-testid="backup-size">
              {{ sizeText }}
            </p>
          </div>
        </div>
        <Button
          class="h-11 w-full sm:h-10 sm:w-auto" :disabled="!!busy" data-testid="backup-download" @click="download"
        >
          <Icon name="lucide:download" class="mr-2 h-4 w-4" aria-hidden="true" />
          {{ busy === 'download' ? 'Preparing…' : 'Download backup' }}
        </Button>
        <p class="text-xs text-muted-foreground">
          Keep the file on another device, and private: it holds all your data. The keys for AI chat, YouTube,
          notifications and other services are not in it.
        </p>

        <div class="space-y-3 border-t border-border pt-5">
          <div class="space-y-1">
            <h4 class="text-sm font-semibold">Restore a backup</h4>
            <p class="text-sm text-muted-foreground">
              Replaces what is in HoppyBrew now. You see what is in the file before anything changes.
            </p>
          </div>
          <input
            ref="picker" type="file" accept=".zip,application/zip" class="hidden" tabindex="-1"
            aria-hidden="true" data-testid="backup-file" @change="chosen"
          >
          <Button
            variant="outline" class="h-11 w-full sm:h-10 sm:w-auto" :disabled="!!busy" data-testid="backup-choose"
            @click="picker?.click()"
          >
            {{ chooseText }}
          </Button>
        </div>
      </template>
      <p v-if="error" class="text-sm text-destructive" role="alert" data-testid="backup-error">{{ error }}</p>
      <Button
        v-if="lookAgain" variant="outline" class="h-11 w-full sm:h-10 sm:w-auto" :disabled="!!busy"
        data-testid="backup-look-again" @click="look"
      >
        Check the file again
      </Button>
      <p v-if="message" class="text-sm text-good-text" role="status" data-testid="backup-message">{{ message }}</p>
    </CardContent>

    <BackupRestoreDialog
      :found="found" :restoring="busy === 'restore'" :error="restoreError" @close="cancel" @confirm="restore"
    />

    <AlertDialog :open="askUndo" @update:open="(open: boolean) => { if (!open && busy !== 'undo') askUndo = false }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Undo the restore?</AlertDialogTitle>
          <AlertDialogDescription>
            HoppyBrew goes back to how it was before the restore. What you added since then goes away, for good.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p v-if="restoreError" class="text-sm text-destructive" role="alert">{{ restoreError }}</p>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="busy === 'undo'">Cancel</AlertDialogCancel>
          <Button variant="destructive" :disabled="!!busy" data-testid="backup-undo-confirm" @click="undo">
            {{ busy === 'undo' ? 'Undoing…' : 'Undo the restore' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Card>
</template>

<script setup lang="ts">
/**
 * Settings, Backup (docs/backup.md): download everything as one file, and
 * replace everything with such a file. For an admin; the API refuses others.
 */
import { computed, nextTick, onMounted, ref } from 'vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import BackupRestoreDialog from '@/components/settings/BackupRestoreDialog.vue'
import { canLookAgain, useBackup, type BackupContents, type BackupStatus } from '@/composables/useBackup'
import { formatDate } from '~/lib/dates'
import { errorMessage } from '@/lib/errors'
import { fromServer } from '@/lib/translateServer'
import { tx } from '@/lib/translate'

const api = useBackup()

const loading = ref(true)
const status = ref<BackupStatus | null>(null)
const busy = ref<'' | 'download' | 'upload' | 'look' | 'restore' | 'undo'>('')
const share = ref(0)
const error = ref('')
const restoreError = ref('')
const message = ref('')
const pictures = ref(true)
const picker = ref<HTMLInputElement | null>(null)
const upload = ref('')
const lookAgain = ref(false)
const found = ref<BackupContents | null>(null)
const askUndo = ref(false)

const megabytes = (bytes: number) => tx('{0} MB', [Math.max(1, Math.round(bytes / 1024 ** 2))])
const sizeText = computed(() => {
  const { size = 0, product_pictures_size: more = 0 } = status.value ?? {}
  return tx('With them about {0}, without them about {1}', [megabytes(size + more), megabytes(size)])
})
const lastText = computed(() => {
  const last = status.value?.last_backup_at
  if (!last) return tx('You have not downloaded a backup yet.')
  const days = Math.floor((Date.now() - new Date(last).getTime()) / 86_400_000)
  const day = formatDate(last)
  return days < 1
    ? tx('Last backup: {0}', [day])
    : tx('Last backup: {0} ({1})', [day, days === 1 ? tx('1 day ago') : tx('{0} days ago', [days])])
})
const restoredText = computed(() =>
  tx('Restored the backup of {0}.', [formatDate(status.value?.undo?.backup_from)])
)
const undoUntil = computed(() => tx('Possible until {0}', [formatDate(status.value?.undo?.until)]))
const chooseText = computed(() => {
  if (busy.value === 'upload') return tx('Uploading… {0} %', [Math.floor(share.value * 100)])
  if (busy.value === 'look') return tx('Checking the file…')
  return tx('Choose a backup file…')
})

const why = (e: unknown, otherwise: string) => fromServer(errorMessage(e, otherwise))

async function load() {
  try {
    status.value = await api.getStatus()
  } catch (e) {
    error.value = why(e, tx('The backups could not be read.'))
  } finally {
    loading.value = false
  }
}

async function download() {
  busy.value = 'download'
  error.value = message.value = ''
  try {
    // A link and not a fetch: the browser saves it as it comes, however large.
    const link = document.createElement('a')
    link.href = await api.create(pictures.value)
    link.download = ''
    link.click()
    message.value = tx('Your browser is saving the backup.')
    if (status.value) status.value.last_backup_at = new Date().toISOString()
  } catch (e) {
    error.value = why(e, tx('The backup could not be made.'))
  } finally {
    busy.value = ''
  }
}

async function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  busy.value = 'upload'
  share.value = 0
  lookAgain.value = false
  error.value = restoreError.value = message.value = ''
  try {
    upload.value = await api.upload(file, (done) => { share.value = done })
  } catch (e) {
    error.value = why(e, tx('The file could not be uploaded. Nothing was changed.'))
    return
  } finally {
    busy.value = ''
    // So that choosing the same file again counts as a choice.
    input.value = ''
  }
  await look()
}

/** What is in the file that was sent; again, after there was no room to unpack it. */
async function look() {
  busy.value = 'look'
  error.value = ''
  lookAgain.value = false
  try {
    found.value = await api.look(upload.value)
  } catch (e) {
    error.value = why(e, tx('The file could not be uploaded. Nothing was changed.'))
    lookAgain.value = canLookAgain(e)
  } finally {
    busy.value = ''
  }
}

function cancel() {
  if (busy.value) return
  found.value = null
  // Only tidying: the server drops it by itself within a day.
  api.drop(upload.value).catch(() => {})
}

/** Every page holds data from before: start again, signed in or not. */
const startAgain = (staySignedIn: boolean) =>
  staySignedIn ? window.location.reload() : window.location.assign('/login')

async function replace(what: 'restore' | 'undo', work: () => Promise<{ you_stay: boolean }>) {
  busy.value = what
  restoreError.value = ''
  try {
    startAgain((await work()).you_stay)
  } catch (e) {
    restoreError.value = why(e, tx('The answer got lost. Reload the page to see how things stand.'))
    busy.value = ''
  }
}
const restore = () => replace('restore', () => api.restore(upload.value))
const undo = () => replace('undo', api.undo)

onMounted(async () => {
  await load()
  if (window.location.hash !== '#backup') return
  // The router looked for the card before it was there.
  await nextTick()
  document.getElementById('backup')?.scrollIntoView?.()
})
</script>
