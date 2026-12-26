<template>
  <div>
    <header class="mb-8">
      <h1 class="text-2xl font-semibold">Create New Batch</h1>
      <p class="mt-1 text-muted-foreground">
        Look it over and press Create Batch. It starts in Planning, and nothing is taken from your stock yet.
      </p>
    </header>
    <!--
      The shared Input, Select and Label, like the other forms (#643). The
      fields, their `required` and the body posted are what they were: the
      Select keeps a recipe id a number, and a required Select renders a hidden
      native <select required> that the browser validates on submit.
    -->
    <form @submit.prevent="createBatch">
      <div class="mb-4 space-y-2">
        <Label for="recipe">Recipe</Label>
        <!-- Which drink: only while the recipes hold more than one, so a
             beer-only library sees the picker it always did. The batch takes
             its type from the recipe (lib/beverageTypes.ts). -->
        <div
          v-if="showBeverage"
          class="flex flex-wrap gap-2"
          role="group"
          aria-label="Beverage"
          data-testid="new-batch-beverage-filter"
        >
          <Button
            v-for="option in beverageChoices"
            :key="option.value"
            type="button"
            size="sm"
            class="min-h-11 px-4"
            :variant="selectedBeverage === option.value ? 'default' : 'outline'"
            :aria-pressed="selectedBeverage === option.value"
            :data-testid="`new-batch-beverage-${option.value}`"
            @click="selectedBeverage = option.value"
          >
            {{ option.label }}
          </Button>
        </div>
        <Select v-model="newBatch.recipe_id" required>
          <SelectTrigger id="recipe">
            <SelectValue placeholder="Select a recipe" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="recipe in pickableRecipes"
              :key="recipe.id"
              :value="recipe.id"
            >
              {{ recipe.name }}
            </SelectItem>
          </SelectContent>
        </Select>
        <p
          v-if="showBeverage && chosenRecipe"
          class="flex items-center gap-2 text-sm text-muted-foreground"
          data-testid="new-batch-beverage-note"
        >
          <BeverageTypeBadge :type="chosenRecipe.beverage_type" />
          The batch takes its type from the recipe.
        </p>
        <p v-if="notBrewableYet" class="text-sm text-muted-foreground" data-testid="not-brewable-note">
          {{ notBrewableYet }}
        </p>
      </div>

      <!-- Inventory Availability Check -->
      <InventoryAvailabilityCheck
        v-if="newBatch.recipe_id"
        :recipe-id="newBatch.recipe_id"
      />

      <div class="mb-4 space-y-2">
        <Label for="batch_name">Batch Name</Label>
        <Input
          id="batch_name"
          v-model="newBatch.batch_name"
          type="text"
          required
        />
      </div>
      <div class="mb-4 space-y-2">
        <Label for="batch_number">Batch Number</Label>
        <Input
          id="batch_number"
          v-model="newBatch.batch_number"
          type="number"
          required
        />
      </div>
      <!--
        Any decimal size (#654): with no `step` the step was 1 and the browser
        refused 21.5 L, so Create Batch did nothing. Not below 0, which the
        server refuses too. The batch number above stays whole.
      -->
      <div class="mb-4 space-y-2">
        <Label for="batch_size">Batch Size (L)</Label>
        <Input
          id="batch_size"
          v-model="newBatch.batch_size"
          type="number"
          step="any"
          min="0"
          required
        />
      </div>
      <div class="mb-4 space-y-2">
        <Label for="brewer">Brewer</Label>
        <Input id="brewer" v-model="newBatch.brewer" type="text" required />
      </div>
      <div class="mb-4 space-y-2">
        <Label for="brew_date">Brew Date</Label>
        <Input
          id="brew_date"
          v-model="newBatch.brew_date"
          type="date"
          required
        />
      </div>
      <section v-if="earlier" class="mb-4 rounded-lg border bg-card p-4" data-testid="new-batch-earlier">
        <h2 class="font-semibold">From batch #{{ earlier.batch_number ?? earlier.batch_id }}</h2>
        <BrewAgainComesAlong class="mt-1" :info="earlier" />
        <p class="mt-2 text-sm text-muted-foreground">You can change each of them in Planning.</p>
      </section>
      <p v-else-if="earlierProblem" class="mb-4 text-sm text-destructive" role="alert">{{ earlierProblem }}</p>
      <div class="flex justify-end gap-2">
        <Button type="button" variant="outline" data-testid="new-batch-cancel" @click="router.back()">Cancel</Button>
        <Button type="submit">Create Batch</Button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { calendarDay } from '@/composables/calendarDay'
import { computed, ref, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import InventoryAvailabilityCheck from '@/components/batch/InventoryAvailabilityCheck.vue'
import BeverageTypeBadge from '@/components/BeverageTypeBadge.vue'
import { useBeverageTypeFilter, type BeverageTypeChoice } from '@/composables/useBeverageTypeFilter'
import BrewAgainComesAlong from '@/components/batch/BrewAgainComesAlong.vue'
import { pickWriteFields } from '@/composables/writePayload'
import { useBrewAgain } from '@/composables/useBrewAgain'
import { refusedAs } from '@/composables/useApi'
import { useBatches } from '@/composables/useBatches'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useRecipes } from '@/composables/useRecipes'
import { beverageTypeDefinition, beverageTypeOf } from '@/lib/beverageTypes'

import type { BrewAgain } from '@/lib/brewAgain'
import { errorMessage } from '@/lib/errors'
import type { Recipe } from '~/types/recipe'
import { tx } from '@/lib/translate'

// Define interface for new batch
interface NewBatch {
  recipe_id: string
  batch_name: string
  batch_number: number
  batch_size: number
  brewer: string
  brew_date: string
}

const recipes = ref<Recipe[]>([])
// A recipe of a type whose batch screens do not exist yet is left out of the
// picker, and the form says why (lib/beverageTypes.ts: `brewable`).
const brewableRecipes = computed(() =>
  recipes.value.filter((recipe) => beverageTypeDefinition(recipe.beverage_type).brewable)
)
const notBrewableYet = computed(() => {
  const hints = new Set(
    recipes.value
      .map((recipe) => beverageTypeDefinition(recipe.beverage_type))
      .filter((definition) => !definition.brewable)
      .map((definition) => definition.brewHint)
  )
  return [...hints].join(' ')
})
// The picker by drink: All / Beer / Cider, from the types the brewable
// recipes hold, remembered in this browser like the list pages' filter
// (`useBeverageTypeFilter`). Hidden, and no filter at all, with one type.
const beverageFilter = useBeverageTypeFilter<Recipe>('new-batch', () => brewableRecipes.value)
const selectedBeverage = beverageFilter.selected
const showBeverage = beverageFilter.visible
const beverageChoices = computed<{ value: BeverageTypeChoice; label: string }[]>(() => [
  { value: 'all', label: tx('All') },
  ...beverageFilter.options.value,
])
const pickableRecipes = computed(() => beverageFilter.apply(brewableRecipes.value))
const chosenRecipe = computed(() =>
  recipes.value.find((recipe) => String(recipe.id) === String(newBatch.value.recipe_id))
)
const newBatch = ref<NewBatch>({
  recipe_id: '',
  batch_name: '',
  batch_number: 1, // Default batch number
  batch_size: 0,
  brewer: '',
  brew_date: calendarDay(new Date())!, // Default to today
})
const loading = ref(false)
const router = useRouter()
const route = useRoute()
const { listRecipes } = useRecipes()
const { createBatchFromForm, batches, fetchAll: fetchBatches } = useBatches()
const { user, load: loadUser } = useCurrentUser()

// "Plan a batch" on a recipe: `?recipe=<recipe>`. The rest comes with it below.
if (Number(route.query.recipe)) newBatch.value.recipe_id = Number(route.query.recipe) as unknown as string

// The next number, as "Brew again" counts it. Left at 1 when the list cannot be read.
async function suggestNumber() {
  await fetchBatches()
  if (route.query.again || Number(newBatch.value.batch_number) !== 1) return
  newBatch.value.batch_number = Math.max(0, ...batches.value.map((batch) => Number(batch.batch_number) || 0)) + 1
}

/**
 * "Brew again" (#184): `?again=<batch>&recipe=<recipe>`. The form starts as
 * that batch was, and the new batch gets its profiles. Read again here, so the
 * address is short and still right after a reload.
 */
const earlier = ref<BrewAgain | null>(null)
const earlierProblem = ref('')
async function startFromEarlier() {
  const { again } = route.query
  if (!again) return
  try {
    const found = await useBrewAgain().look(String(again))
    earlier.value = found
    Object.assign(newBatch.value, {
      batch_name: found.recipe_name ?? '',
      batch_number: found.next_batch_number,
      batch_size: found.batch_size ?? newBatch.value.batch_size,
      brewer: found.brewer ?? '',
    })
  } catch (e) {
    earlierProblem.value = errorMessage(e, tx('The earlier batch could not be read, so its profiles do not come along.'))
  }
}

/**
 * The size starts at the chosen recipe's (#628). It was 0 whatever the
 * recipe, and a batch made without touching it had no size -- nothing to
 * scale from later. The name and the brewer start from the recipe too. What
 * the brewer typed is kept when the recipe changes; the server scales the
 * batch's amounts to the size.
 */
const recipeOf = (id: string) => recipes.value.find((r) => String(r.id) === String(id))
const recipeSize = (id: string) => Number(recipeOf(id)?.batch_size) || 0
const recipeBrewer = (id: string) => recipeOf(id)?.brewer ?? ''
function fillFromRecipe(id: string, previous = '') {
  const form = newBatch.value
  const recipe = recipeOf(id)
  if (!recipe) return
  const current = Number(form.batch_size) || 0
  const size = recipeSize(id)
  if ((current === 0 || current === recipeSize(previous)) && size > 0) form.batch_size = size
  if (!form.batch_name || form.batch_name === recipeOf(previous)?.name) form.batch_name = recipe.name
  if (!form.brewer || form.brewer === recipeBrewer(previous)) form.brewer = recipeBrewer(id) || user.value?.full_name || ''
}
watch(() => newBatch.value.recipe_id, (id, previous) => fillFromRecipe(id, previous))

// The recipe on the form is always one the picker offers. Arriving from a
// recipe's "Brew this", the filter follows that recipe's type; narrowing the
// filter away from the chosen recipe clears the choice.
function showChosenRecipeType() {
  const chosen = chosenRecipe.value
  if (!chosen || !showBeverage.value || selectedBeverage.value === 'all') return
  const type = beverageTypeOf(chosen.beverage_type)
  if (selectedBeverage.value !== type) selectedBeverage.value = type
}
watch(selectedBeverage, (choice) => {
  const chosen = chosenRecipe.value
  if (chosen && choice !== 'all' && beverageTypeOf(chosen.beverage_type) !== choice) {
    newBatch.value.recipe_id = ''
  }
})

async function fetchRecipes() {
  try {
    loading.value = true
    recipes.value = await listRecipes().catch(refusedAs(tx('Failed to fetch recipes')))
    // The address has the recipe's id as text; the picker wants the recipe's own.
    if (chosenRecipe.value) newBatch.value.recipe_id = chosenRecipe.value.id as string
    fillFromRecipe(newBatch.value.recipe_id)
    showChosenRecipeType()
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

async function createBatch() {
  try {
    const createdBatch = await createBatchFromForm(
      pickWriteFields({ ...earlier.value?.profiles, ...newBatch.value }, 'BatchCreate')
    ).catch(refusedAs(tx('Failed to create batch')))
    // Navigate to the new batch detail page (in planning state)
    router.push(`/batches/${createdBatch.id}`)
  } catch (error) {
    console.error(error)
  }
}

onMounted(() => {
  loadUser()
  fetchRecipes()
  suggestNumber()
  startFromEarlier()
})
</script>

<style scoped>
/* Add any component-specific styles here */
</style>
