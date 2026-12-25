<script setup lang="ts">
/**
 * "Getting started": the first things to do in a new install (2.1.0).
 *
 * The dashboard decides when it is shown (`lib/gettingStarted.ts`: a writer,
 * a new install, not hidden); this only lists the steps, each a link to the
 * page where it is done, and offers to hide itself. A step is never ticked
 * off: the summary does not know about passwords or equipment, and a half-
 * ticked list that is wrong is worse than a plain one.
 */
import { ref } from 'vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import OnYourPhone from '@/components/dashboard/OnYourPhone.vue'
import { useSetup } from '@/composables/useSetup'
import { errorMessage } from '@/lib/errors'
import { tx } from '@/lib/translate'

defineProps<{
  /** The password was chosen on the welcome page, not made up by HoppyBrew. */
  welcomed?: boolean
  /** An administrator: may fill HoppyBrew with the made-up brewery. */
  mayAddDemo?: boolean
}>()
const emit = defineEmits<{ dismiss: []; added: [] }>()

const { addDemo: add } = useSetup()
const adding = ref(false)
const error = ref('')

async function addDemo() {
  adding.value = true
  error.value = ''
  try {
    await add()
    emit('added')
  } catch (e) {
    error.value = errorMessage(e, tx('The made-up brewery could not be added.'))
  } finally {
    adding.value = false
  }
}

const linkClass =
  'font-medium text-primary underline-offset-4 hover:underline focus-visible:underline'
/** Counted by the browser: a list without its first step still starts at 1. */
const numberClass =
  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground [counter-increment:step] before:content-[counter(step)]'
</script>

<template>
  <Card data-testid="getting-started" class="border-primary/30 bg-primary/5">
    <CardHeader class="flex flex-row items-start justify-between gap-ha-sm space-y-0 pb-2">
      <div class="grid gap-1">
        <CardTitle class="flex items-center gap-ha-sm text-ha-lg">
          <Icon name="lucide:rocket" class="h-5 w-5 text-here" /> Getting started
        </CardTitle>
        <CardDescription>A few steps from a new install to your first batch.</CardDescription>
      </div>
      <Button
        variant="ghost"
        size="sm"
        class="shrink-0"
        data-testid="getting-started-dismiss"
        aria-label="Hide getting started"
        @click="$emit('dismiss')"
      >
        <Icon name="lucide:x" class="h-4 w-4 sm:mr-1" />
        <span class="hidden sm:inline">Hide</span>
      </Button>
    </CardHeader>
    <CardContent class="grid gap-ha-sm">
      <ol class="grid gap-2 text-sm [counter-reset:step]">
        <li v-if="!welcomed" class="flex items-start gap-3" data-testid="getting-started-step">
          <span :class="numberClass" />
          <span class="min-w-0 pt-0.5">
            <NuxtLink to="/account" :class="linkClass">Change your password</NuxtLink>
            <span class="text-muted-foreground"> under My Account.</span>
          </span>
        </li>
        <li class="flex items-start gap-3" data-testid="getting-started-step">
          <span :class="numberClass" />
          <span class="min-w-0 pt-0.5">
            <NuxtLink to="/profiles/equipment" :class="linkClass">Add your equipment</NuxtLink>
            <span class="text-muted-foreground"> (Profiles &gt; Equipment), so recipes use your volumes and efficiency.</span>
          </span>
        </li>
        <li class="flex items-start gap-3" data-testid="getting-started-step">
          <span :class="numberClass" />
          <span class="min-w-0 pt-0.5">
            <!-- The spaces live inside the spans: Vue drops whitespace-only
                 text between tags that a line break separates. -->
            <NuxtLink to="/recipes" :class="linkClass">Create a recipe</NuxtLink><span
              class="text-muted-foreground"
            >, or import yours from </span><NuxtLink
              to="/imports/brewfather"
              :class="linkClass"
            >Brewfather</NuxtLink><span class="text-muted-foreground"> or </span><NuxtLink
              to="/ImportXML"
              :class="linkClass"
            >BeerXML</NuxtLink><span class="text-muted-foreground">.</span>
          </span>
        </li>
        <li class="flex items-start gap-3" data-testid="getting-started-step">
          <span :class="numberClass" />
          <span class="min-w-0 pt-0.5">
            <NuxtLink to="/batches/newBatch" :class="linkClass">Start a batch</NuxtLink>
            <span class="text-muted-foreground"> from a recipe and follow it through brew day.</span>
          </span>
        </li>
      </ol>
      <p class="border-t pt-ha-sm text-sm text-muted-foreground">
        Also worth doing: load the
        <NuxtLink to="/beer-styles" :class="linkClass">styles</NuxtLink>,
        so recipes can be matched to a style. Moving from another computer?
        <NuxtLink to="/settings#backup" :class="linkClass">Restore a backup</NuxtLink>.
      </p>
      <div v-if="mayAddDemo" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <span>Just looking around?</span>
        <Button variant="outline" size="sm" :disabled="adding" data-testid="getting-started-demo" @click="addDemo">
          {{ adding ? 'Filling HoppyBrew…' : 'Fill it with a made-up brewery' }}
        </Button>
        <span>You can remove it again with one click.</span>
      </div>
      <p v-if="error" class="text-sm text-destructive" role="alert">{{ error }}</p>
      <OnYourPhone />
    </CardContent>
  </Card>
</template>
