<script setup lang="ts">
/**
 * "Brew again": the next batch, started from one that was brewed (#184).
 *
 * It says what was changed from the recipe last time, and asks whether the
 * next brew takes that along. If it does, a new recipe is made with those
 * amounts; the old one stays as it is. If nothing was changed there is nothing
 * to ask, and no copy is made. The profiles belong to the batch, so they are
 * handed on either way.
 *
 * Only the choice is made here. The batch itself is made on the new-batch
 * form, which this fills in, or later from the recipe.
 */
import { computed, ref, watch } from 'vue'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import BrewAgainComesAlong from '@/components/batch/BrewAgainComesAlong.vue'
import { resultRows } from '@/composables/asBrewed'
import type { Batch } from '@/composables/useBatches'
import { useBrewAgain } from '@/composables/useBrewAgain'
import { changeName, changeText, recipeNameFor, type BrewAgain } from '@/lib/brewAgain'
import { errorMessage } from '@/lib/errors'
import { tx } from '@/lib/translate'

const props = defineProps<{ open: boolean; batch: Batch }>()
const emit = defineEmits<{ 'update:open': [open: boolean] }>()

const router = useRouter()
const { look, makeRecipe } = useBrewAgain()

const info = ref<BrewAgain | null>(null)
const problem = ref('')
const amounts = ref<'brewed' | 'original'>('brewed')
const name = ref('')
const busy = ref(false)

async function load() {
  info.value = null
  problem.value = ''
  const batchId = props.batch.id
  try {
    const found = await look(batchId)
    if (batchId !== props.batch.id) return
    info.value = found
    amounts.value = found.changes.length || !found.original ? 'brewed' : 'original'
    name.value = recipeNameFor(found, 'brewed')
  } catch (e) {
    problem.value = errorMessage(e, tx('This batch could not be read.'))
  }
}
watch(() => props.open, (open) => { if (open) load() }, { immediate: true })

/** The new batch gets a recipe of its own, so it needs a name. */
const makesRecipe = computed(() => amounts.value === 'brewed')

/** Alcohol and efficiency as they came out; what was not measured is left out. */
const figures = computed(() =>
  resultRows(props.batch.as_brewed, props.batch.brew_losses).filter(
    (row) => ['abv', 'brewhouse_efficiency'].includes(row.key) && row.value !== null
  )
)
const wentSomehow = computed(
  () => figures.value.length > 0 || props.batch.taste_rating != null || !!props.batch.taste_notes
)

async function made(from: 'brewed' | 'original', called: string): Promise<number | null> {
  if (!called.trim()) {
    problem.value = tx('Give the new recipe a name.')
    return null
  }
  return Number((await makeRecipe(props.batch.id, { amounts: from, name: called.trim() })).id)
}

async function go(next: 'plan' | 'edit') {
  const found = info.value
  if (!found || busy.value) return
  busy.value = true
  problem.value = ''
  try {
    let recipe: number | null
    if (makesRecipe.value) recipe = await made('brewed', name.value)
    // The original stays as it is: what is changed is a copy.
    else if (next === 'edit') recipe = await made('original', recipeNameFor(found, 'original'))
    else recipe = found.original!.id
    if (recipe === null) return
    emit('update:open', false)
    await router.push(
      next === 'edit'
        ? { path: `/recipes/${recipe}`, query: { edit: '1' } }
        : { path: '/batches/newBatch', query: { again: String(props.batch.id), recipe: String(recipe) } }
    )
  } catch (e) {
    problem.value = errorMessage(e, tx('The recipe could not be made.'))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="$emit('update:open', $event)">
    <DialogContent
      class="grid-cols-1 sm:max-w-4xl sm:max-h-[90dvh] sm:overflow-y-auto"
      data-testid="brew-again-dialog"
    >
      <DialogHeader>
        <DialogTitle>Brew {{ info?.recipe_name || batch.recipe?.name || batch.batch_name }} again</DialogTitle>
        <DialogDescription>Choose what the next batch starts from.</DialogDescription>
      </DialogHeader>

      <p v-if="!info && !problem" class="py-4 text-sm text-muted-foreground" role="status">Reading the batch…</p>
      <Button v-else-if="!info" variant="outline" class="justify-self-start" @click="load">Try again</Button>

      <div v-if="info" class="grid min-w-0 gap-x-8 gap-y-6 md:grid-cols-[3fr_2fr]">
        <div class="min-w-0 space-y-5">
          <section v-if="info.changes.length" data-testid="brew-again-changes">
            <h3 class="font-semibold">
              {{ info.original_edited_since ? 'How it differs from the recipe today' : 'What you changed last time' }}
            </h3>
            <p v-if="info.original_edited_since" class="mt-1 text-sm text-muted-foreground">
              The recipe was edited after this batch was made, so some of this may be the recipe's change.
            </p>
            <ul class="mt-1 divide-y text-sm">
              <li v-for="(change, i) in info.changes" :key="i" class="flex justify-between gap-4 py-2">
                <span class="min-w-0 break-words">{{ changeName(change) }}</span>
                <span class="text-right tabular-nums">
                  <span v-if="changeText(change).before" class="text-muted-foreground">
                    {{ changeText(change).before }} <span aria-hidden="true">→</span><span class="sr-only">became</span>
                  </span>
                  {{ ' ' }}<strong class="font-semibold">{{ changeText(change).after }}</strong>
                </span>
              </li>
            </ul>
          </section>
          <section v-else-if="info.original" data-testid="brew-again-unchanged">
            <h3 class="font-semibold">Nothing was changed</h3>
            <p class="mt-1 text-sm text-muted-foreground">
              You brewed it as the recipe says, so the new batch starts from the same recipe.
            </p>
          </section>
          <section v-else data-testid="brew-again-no-original">
            <h3 class="font-semibold">The recipe is gone</h3>
            <p class="mt-1 text-sm text-muted-foreground">
              It was deleted after you brewed it. The batch remembers what went in, so a new recipe is made from that.
            </p>
          </section>

          <fieldset v-if="info.changes.length" class="space-y-2">
            <legend class="sr-only">Start from</legend>
            <label class="flex cursor-pointer gap-3 rounded-md border p-3 has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input v-model="amounts" type="radio" name="brew-again-from" value="brewed" class="mt-1 h-4 w-4 shrink-0 accent-primary" data-testid="brew-again-brewed">
              <span><span class="block font-medium">As I brewed it</span>
                <span class="block text-sm text-muted-foreground">Makes a new recipe with these amounts.</span></span>
            </label>
            <label class="flex cursor-pointer gap-3 rounded-md border p-3 has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input v-model="amounts" type="radio" name="brew-again-from" value="original" class="mt-1 h-4 w-4 shrink-0 accent-primary" data-testid="brew-again-original">
              <span><span class="block font-medium">The original recipe</span>
                <span class="block text-sm text-muted-foreground">Without the changes. No new recipe is made.</span></span>
            </label>
          </fieldset>

          <div v-if="makesRecipe" class="space-y-2">
            <Label for="brew-again-name">Name of the new recipe</Label>
            <Input id="brew-again-name" v-model="name" maxlength="255" autocomplete="off" />
          </div>
        </div>

        <div class="min-w-0 space-y-5">
          <section v-if="wentSomehow" data-testid="brew-again-results">
            <h3 class="font-semibold">How it went</h3>
            <dl class="mt-1 divide-y text-sm">
              <div v-for="row in figures" :key="row.key" class="flex justify-between gap-4 py-2">
                <dt class="text-muted-foreground">{{ row.label }}</dt>
                <dd class="text-right font-medium tabular-nums">
                  {{ row.value }}<span v-if="row.planned" class="font-normal text-muted-foreground">, planned {{ row.planned }}</span>
                </dd>
              </div>
              <div v-if="batch.taste_rating != null" class="flex justify-between gap-4 py-2">
                <dt class="text-muted-foreground">Last tasting</dt>
                <dd class="font-medium tabular-nums">{{ batch.taste_rating }} / 100</dd>
              </div>
            </dl>
            <p v-if="batch.taste_notes" class="mt-2 line-clamp-4 whitespace-pre-line text-sm" data-testid="brew-again-note">{{ batch.taste_notes }}</p>
          </section>
          <section v-if="info.comes_along.length || info.profiles.yeast_calc_settings">
            <h3 class="font-semibold">Comes along</h3>
            <BrewAgainComesAlong class="mt-1" :info="info" />
          </section>
        </div>
      </div>

      <p v-if="problem" class="text-sm text-destructive" role="alert" data-testid="brew-again-problem">{{ problem }}</p>

      <DialogFooter class="gap-2">
        <Button variant="ghost" class="min-h-10" @click="$emit('update:open', false)">Cancel</Button>
        <Button variant="outline" class="min-h-10" :disabled="!info || busy" data-testid="brew-again-edit" @click="go('edit')">
          Change the recipe first
        </Button>
        <Button class="min-h-10" :disabled="!info || busy" data-testid="brew-again-plan" @click="go('plan')">
          Plan the batch
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
