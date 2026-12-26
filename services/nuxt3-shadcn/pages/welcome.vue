<template>
  <main class="flex min-h-screen items-center justify-center bg-muted/30 p-4">
    <form
      class="w-full max-w-sm space-y-4 rounded-xl border border-border bg-background p-6 shadow-sm"
      data-testid="welcome" @submit.prevent="submit"
    >
      <div class="flex flex-col items-center space-y-2 text-center">
        <Logo :show-name="false" class="justify-center" />
        <h1 class="text-xl font-semibold">{{ title }}</h1>
        <p class="text-sm text-muted-foreground">{{ intro }}</p>
      </div>

      <div v-if="step === 'start'" class="space-y-1">
        <Label for="app-language">Language</Label>
        <LanguageSelect />
      </div>

      <div v-if="needsCode" class="space-y-1 rounded-md border border-warn p-3">
        <Label for="code">Code</Label>
        <Input
          id="code" v-model="code" autocomplete="off" autocapitalize="characters" spellcheck="false" required
          class="font-mono" aria-describedby="code-help"
        />
        <p id="code-help" class="text-xs text-muted-foreground">
          So that nobody else can take this HoppyBrew. Type this on the computer it runs on, in the folder with
          compose.yaml: <code class="font-mono" translate="no">docker compose logs app</code>. Or restart HoppyBrew:
          in the first hour your home network needs no code.
        </p>
      </div>

      <template v-if="step === 'restore'">
        <input
          ref="picker" type="file" accept=".zip,application/zip" class="hidden" tabindex="-1" aria-hidden="true"
          data-testid="welcome-file" @change="chosen"
        >
        <Button type="submit" class="h-11 w-full" :disabled="!!busy" data-testid="welcome-choose">
          {{ chooseText }}
        </Button>
      </template>
      <template v-else>
        <div class="space-y-1">
          <Label for="username">Your name</Label>
          <Input id="username" v-model="username" autocomplete="username" maxlength="50" required />
        </div>
        <div class="space-y-1">
          <Label for="password">Password</Label>
          <div class="relative">
            <Input
              id="password" v-model="password" :type="shown ? 'text' : 'password'" autocomplete="new-password"
              minlength="8" required class="pr-11" aria-describedby="password-help"
            />
            <button
              type="button" class="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted-foreground"
              :aria-label="shown ? 'Hide the password' : 'Show the password'" @click="shown = !shown"
            >
              <Icon :name="shown ? 'lucide:eye-off' : 'lucide:eye'" class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p id="password-help" class="text-xs text-muted-foreground">At least 8 characters</p>
        </div>
        <Button type="submit" class="h-11 w-full" :disabled="!!busy" data-testid="welcome-start">
          {{ startText }}
        </Button>
      </template>

      <p v-if="error" class="text-sm text-destructive" role="alert" data-testid="welcome-error">{{ error }}</p>
      <Button
        v-if="lookAgain && step === 'restore'" type="button" variant="outline" class="h-11 w-full"
        :disabled="!!busy" data-testid="welcome-look-again" @click="look"
      >
        Check the file again
      </Button>

      <div class="space-y-2 border-t border-border pt-4 text-sm text-muted-foreground">
        <template v-if="step === 'start'">
          <p>
            <button type="button" :class="linkClass" data-testid="welcome-restore" @click="go('restore')">Restore a backup</button>
            <span>&nbsp;from another computer</span>
          </p>
          <p>
            <button type="button" :class="linkClass" data-testid="welcome-look" @click="go('look')">Look around first</button>
            <span>&nbsp;with a made-up brewery you can remove again</span>
          </p>
        </template>
        <button v-else type="button" :class="linkClass" :disabled="!!busy" @click="go('start')">Back</button>
      </div>
    </form>

    <BackupRestoreDialog
      :found="found" fresh :restoring="busy === 'restore'" :error="restoreError" @close="cancel" @confirm="restore"
    />
  </main>
</template>

<script setup lang="ts">
/**
 * The first page of a new install (`modules/first_run.py`): a name and a
 * password, or a backup from another computer. The route guard sends people
 * here while there is no account, and away from here afterwards.
 */
import { computed, onMounted, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import LanguageSelect from '@/components/LanguageSelect.vue'
import BackupRestoreDialog from '@/components/settings/BackupRestoreDialog.vue'
import { canLookAgain, useBackup, type BackupContents } from '@/composables/useBackup'
import { useSetup } from '@/composables/useSetup'
import { COOKIE_REFUSED_MESSAGE } from '@/composables/useAuth'
import { errorMessage } from '@/lib/errors'
import { fromServer } from '@/lib/translateServer'
import { suggestedLanguage, switchLanguage, tx } from '@/lib/translate'

definePageMeta({ layout: false })

const setup = useSetup()
const backup = useBackup()
const { refresh, session } = useCurrentUser()

const step = ref<'start' | 'look' | 'restore'>('start')
const busy = ref<'' | 'start' | 'upload' | 'look' | 'restore'>('')
const error = ref('')
const needsCode = ref(false)
const code = ref('')
const username = ref('')
const password = ref('')
const shown = ref(false)

const linkClass =
  'font-medium text-primary underline-offset-4 hover:underline focus-visible:underline pointer-coarse:py-2'

const title = computed(() => ({
  start: tx('Welcome to HoppyBrew'),
  look: tx('Look around first'),
  restore: tx('Restore a backup'),
})[step.value])
const intro = computed(() => ({
  start: tx('Choose how you sign in. You are the administrator, and can add others later.'),
  look: tx('HoppyBrew comes with a made-up brewery in it: recipes, a beer that is fermenting, and stock. Remove it with one click when you want to start your own. Your name and password stay.'),
  restore: tx('Everything comes back as it was in the backup, with its accounts and passwords.'),
})[step.value])
const startText = computed(() => {
  if (busy.value === 'start') return tx('One moment…')
  return step.value === 'look' ? tx('Look around') : tx('Start brewing')
})

const why = (e: unknown, otherwise: string) => fromServer(errorMessage(e, otherwise))
const theCode = () => (needsCode.value ? code.value : null)

function go(where: typeof step.value) {
  step.value = where
  error.value = ''
}

async function ask() {
  try {
    needsCode.value = (await setup.getState()).code
  } catch {
    // The button asks again, and says what is wrong.
  }
}

/** The hour may have ended while the page was open: then the code box comes. */
async function failed(e: unknown, otherwise: string) {
  error.value = why(e, otherwise)
  await ask()
}

function submit() {
  if (step.value === 'restore') picker.value?.click()
  else start()
}

async function start() {
  busy.value = 'start'
  error.value = ''
  try {
    await setup.start({
      username: username.value,
      password: password.value,
      demo: step.value === 'look',
      code: theCode(),
    })
    await refresh()
    if (session.value !== 'signed-in') throw new Error(COOKIE_REFUSED_MESSAGE)
    await navigateTo('/')
  } catch (e) {
    await failed(e, tx('That did not work. Try again.'))
  } finally {
    busy.value = ''
  }
}

// -- A backup from another computer ------------------------------------------

const picker = ref<HTMLInputElement | null>(null)
const share = ref(0)
const upload = ref('')
const lookAgain = ref(false)
const found = ref<BackupContents | null>(null)
const restoreError = ref('')
const chooseText = computed(() => {
  if (busy.value === 'upload') return tx('Uploading… {0} %', [Math.floor(share.value * 100)])
  if (busy.value === 'look') return tx('Checking the file…')
  return tx('Choose a backup file…')
})

async function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  busy.value = 'upload'
  share.value = 0
  lookAgain.value = false
  error.value = restoreError.value = ''
  try {
    await setup.allowRestore(theCode())
    upload.value = await backup.upload(file, (done) => { share.value = done })
  } catch (e) {
    await failed(e, tx('The file could not be uploaded. Nothing was changed.'))
    return
  } finally {
    busy.value = ''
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
    found.value = await backup.look(upload.value)
  } catch (e) {
    lookAgain.value = canLookAgain(e)
    await failed(e, tx('The file could not be uploaded. Nothing was changed.'))
  } finally {
    busy.value = ''
  }
}

function cancel() {
  if (busy.value) return
  found.value = null
  backup.drop(upload.value).catch(() => {})
}

async function restore() {
  busy.value = 'restore'
  restoreError.value = ''
  try {
    await backup.restore(upload.value)
    window.location.assign('/login')
  } catch (e) {
    restoreError.value = why(e, tx('The answer got lost. Reload the page to see how things stand.'))
    busy.value = ''
  }
}

onMounted(() => {
  // Somebody new, in the language of their browser; the box can change it back.
  const language = suggestedLanguage()
  if (language) switchLanguage(language)
  else ask()
})
</script>
