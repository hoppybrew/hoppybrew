<script setup lang="ts">
import { plural } from '~/lib/plural'
/**
 * Recipes Library Page
 * 
 * Modern recipe management with:
 * - Advanced filtering (style, type, ABV range)
 * - Beer color visualization
 * - Style matching indicators
 * - Quick actions (brew, edit, delete)
 */
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { numberOrDash } from '@/composables/numberOrDash'
import { recipeDisplayAbv } from '@/composables/recipeAbv'
import { storedColourIn } from '@/lib/colour'
import { glassLight } from '@/composables/beerLight'
import { getBeerHexFromColor } from '@/lib/beerColor'
import { recipeVitals } from '@/composables/recipeVitals'
import { RECIPE_DETAIL_TYPES, recipeDetailSrmColor } from '@/composables/recipeDetail'
import { colourUnitLabel, useColourUnit } from '@/composables/useColourUnit'
import ListPage from '@/components/list/ListPage.vue'
import ListStatCard from '@/components/list/ListStatCard.vue'
import ListToolbar from '@/components/list/ListToolbar.vue'
import ListViewToggle from '@/components/list/ListViewToggle.vue'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Recipe } from '@/composables/useRecipes'
import { isRenderableImageUrl } from '@/composables/useRecipeImage'
import { useBatches } from '@/composables/useBatches'
import { useBeverageTypeFilter } from '@/composables/useBeverageTypeFilter'
import RecipeListMenu from '@/components/recipe/RecipeListMenu.vue'
import BeverageTypeBadge from '@/components/BeverageTypeBadge.vue'
import { beverageTypeDefinition } from '@/lib/beverageTypes'
import { tx } from '@/lib/translate'

definePageMeta({
  layout: 'default',
})

const router = useRouter()
// Colour in the brewer's EBC/SRM setting, as on the recipe page.
const colourUnit = useColourUnit()
const colourLabel = computed(() => colourUnitLabel(colourUnit.value))
const { recipes, loading, error, fetchAll, remove } = useRecipes()

// Helper to get style name from style (which can be object or string)
const getStyleName = (style: Recipe['style'] | null): string => {
  if (!style) return ''
  return typeof style === 'object' ? style.name || '' : style
}

// Filters
const searchQuery = ref('')
const selectedType = ref<string>('all')
const selectedStyleCategory = ref<string>('all')
const sortBy = ref<'name' | 'abv' | 'ibu' | 'created'>('name')
const sortOrder = ref<'asc' | 'desc'>('asc')
const viewMode = useViewMode<'table' | 'cards'>('recipes', 'table', ['table', 'cards'])
// Beer / Cider / ...: what the recipe makes, which is not the "Type" above
// (the brewing method). The filter and the badges only show while the library
// holds more than one beverage, so a beer-only library looks as it always did.
const beverageFilter = useBeverageTypeFilter<Recipe>('recipes', () => recipes.value)
const selectedBeverage = beverageFilter.selected
const showBeverage = beverageFilter.visible
const beverageOptions = beverageFilter.options

// Track image URLs that failed to load (HTTP 404, CORS, etc.) so we fall back
// to the BeerGlass instead of leaving a broken-image placeholder.
// Issue #41.
const failedImageUrls = ref<Set<string>>(new Set())
const markImageFailed = (url: string | null | undefined) => {
  if (url) failedImageUrls.value.add(url)
}

// `!!url` was the first half of this test, and it let through the 31 recipes
// whose `image_url` is a Brewfather storage path (#382). Those always 404, so
// the `@error` fallback above did eventually show the BeerGlass -- but only
// after a request per thumbnail, which is a miss per image in the app log on
// every render of this list. `isRenderableImageUrl` decides from the string, so
// an unresolvable path never reaches an `<img src>` and the list costs no
// request for it. Shared with the recipe detail page so the two cannot
// disagree about what counts as an image.
const hasUsableImage = (url: string | null | undefined): boolean =>
  isRenderableImageUrl(url) && !failedImageUrls.value.has(url as string)

// Recipe types: the edit form's and the create form's list, so a BIAB recipe
// can be filtered for too.
const recipeTypes = RECIPE_DETAIL_TYPES

// Get unique style categories from recipes
const styleCategories = computed(() => {
  const styles = new Set<string>()
  recipes.value.forEach(r => {
    const styleName = getStyleName(r.style)
    if (styleName) styles.add(styleName)
  })
  return Array.from(styles).sort()
})

// Stats
const stats = computed(() => {
  return {
    total: recipes.value.length,
    allGrain: recipes.value.filter(r => r.type === 'All Grain').length,
    partialMash: recipes.value.filter(r => r.type === 'Partial Mash').length,
    extract: recipes.value.filter(r => r.type === 'Extract').length,
  }
})

// Filtered and sorted recipes
const filteredRecipes = computed(() => {
  let filtered = beverageFilter.apply(recipes.value)

  // Search filter
  if (searchQuery.value) {
    const q = searchQuery.value.toLowerCase()
    filtered = filtered.filter(r =>
      r.name?.toLowerCase().includes(q) ||
      r.type?.toLowerCase().includes(q) ||
      getStyleName(r.style).toLowerCase().includes(q) ||
      r.brewer?.toLowerCase().includes(q)
    )
  }

  // Type filter
  if (selectedType.value !== 'all') {
    filtered = filtered.filter(r => r.type === selectedType.value)
  }

  // Style category filter
  if (selectedStyleCategory.value !== 'all') {
    filtered = filtered.filter(r => getStyleName(r.style) === selectedStyleCategory.value)
  }

  // Sort
  filtered.sort((a, b) => {
    let comparison = 0
    switch (sortBy.value) {
      case 'name':
        comparison = (a.name || '').localeCompare(b.name || '')
        break
      case 'abv':
        comparison = (recipeDisplayAbv(a) ?? 0) - (recipeDisplayAbv(b) ?? 0)
        break
      case 'ibu':
        comparison = (a.ibu || 0) - (b.ibu || 0)
        break
      case 'created':
        comparison = new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
        break
    }
    return sortOrder.value === 'asc' ? comparison : -comparison
  })

  return filtered
})

// Clear filters
const clearFilters = () => {
  searchQuery.value = ''
  selectedType.value = 'all'
  selectedStyleCategory.value = 'all'
  beverageFilter.clear()
  sortBy.value = 'name'
  sortOrder.value = 'asc'
}

// Toggle sort
const toggleSort = (field: typeof sortBy.value) => {
  if (sortBy.value === field) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortBy.value = field
    sortOrder.value = 'asc'
  }
}

// Delete recipe
async function deleteRecipe(recipe: Recipe) {
  if (!confirm(tx('Are you sure you want to delete "{0}"?', [recipe.name]))) return
  try {
    const result = await remove(String(recipe.id))
    if (result.error) {
      alert(tx('Failed to delete recipe: {0}', [result.error.value]))
    } else {
      // Refresh the list after successful deletion
      await fetchAll()
    }
  } catch (error) {
    console.error('Failed to delete recipe:', error)
    alert(tx('Failed to delete recipe'))
  }
}

// Format helpers
// The same three-way rule as the recipe page (#422): NULL is a dash, a stored
// 0 is "0", anything else is the number. The list's dash is the em dash.
function formatNumber(value: number | undefined | null, decimals: number = 1): string {
  return numberOrDash(value, decimals, '—')
}

// Why a batch cannot be started from this recipe, or '' when it can: a type
// whose batch screens do not exist yet says so (lib/beverageTypes.ts).
function brewBlockedHint(recipe: Recipe): string {
  const definition = beverageTypeDefinition(recipe.beverage_type)
  return definition.brewable ? '' : definition.brewHint
}

// Opens the new-batch form with this recipe filled in. Nothing is made until
// the brewer presses Create Batch there.
function planBatch(recipe: Recipe) {
  router.push({ path: '/batches/newBatch', query: { recipe: String(recipe.id) } })
}

// Load recipes on mount
onMounted(async () => {
  await fetchAll()
})
</script>

<template>
  <ListPage
    title="Recipe Library"
    icon="lucide:book-open"
    :count="`${filteredRecipes.length} of ${plural(recipes.length, 'recipe')}`"
    :loading="loading"
    loading-label="Loading recipes…"
    :error="error"
    :empty="recipes.length === 0"
    :no-matches="filteredRecipes.length === 0"
    empty-icon="lucide:book-open"
    empty-title="No recipes yet"
    empty-description="Start building your recipe library by creating your first recipe"
    no-matches-title="No recipes match your filters"
    @clear-filters="clearFilters"
  >
    <template #actions>
      <Button variant="outline" as-child>
        <NuxtLink to="/library/recipes" data-testid="browse-shared-recipes">
          <Icon name="lucide:users" class="w-4 h-4 mr-2" />
          Shared Recipes
        </NuxtLink>
      </Button>
      <Button @click="router.push('/recipes/newRecipe')">
        <Icon name="lucide:plus" class="w-4 h-4 mr-2" />
        New Recipe
      </Button>
    </template>

    <!-- Stats overview: the type tiles filter the list -->
    <template #stats>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ListStatCard label="Total Recipes" :value="stats.total" icon="lucide:book-open" interactive
          :active="selectedType === 'all'" @select="clearFilters" />
        <ListStatCard label="All Grain" :value="stats.allGrain" icon="lucide:wheat"
          tone="bg-malt/15 text-malt" interactive
          :active="selectedType === 'All Grain'" @select="selectedType = 'All Grain'" />
        <ListStatCard label="Partial Mash" :value="stats.partialMash" icon="lucide:beaker"
          tone="bg-stage-brewing/15 text-stage-brewing" interactive
          :active="selectedType === 'Partial Mash'" @select="selectedType = 'Partial Mash'" />
        <ListStatCard label="Extract" :value="stats.extract" icon="lucide:flask-conical"
          tone="bg-water/15 text-water" interactive
          :active="selectedType === 'Extract'" @select="selectedType = 'Extract'" />
      </div>
    </template>

    <template #toolbar>
      <ListToolbar v-model:search="searchQuery" placeholder="Search by name, style, brewer...">
        <!-- Beverage filter: only while more than one beverage is in the library -->
        <Select v-if="showBeverage" v-model="selectedBeverage">
          <SelectTrigger class="w-full sm:w-[150px]" aria-label="Beverage" data-testid="beverage-type-filter">
            <SelectValue placeholder="Beverage" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All beverages</SelectItem>
            <SelectItem v-for="option in beverageOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </SelectItem>
          </SelectContent>
        </Select>

        <!-- Type filter -->
        <Select v-model="selectedType">
          <SelectTrigger class="w-full sm:w-[160px]" aria-label="Type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem v-for="type in recipeTypes" :key="type" :value="type">
              {{ type }}
            </SelectItem>
          </SelectContent>
        </Select>

        <!-- Style filter -->
        <Select v-model="selectedStyleCategory">
          <SelectTrigger class="w-full sm:w-[180px]" aria-label="Style">
            <SelectValue placeholder="Style" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Styles</SelectItem>
            <SelectItem v-for="style in styleCategories" :key="style" :value="style">
              {{ style }}
            </SelectItem>
          </SelectContent>
        </Select>

        <!-- Sort -->
        <Select v-model="sortBy">
          <SelectTrigger class="w-full sm:w-[140px]" aria-label="Sort by">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name">Name</SelectItem>
            <SelectItem value="abv">ABV</SelectItem>
            <SelectItem value="ibu">IBU</SelectItem>
            <SelectItem value="created">Created</SelectItem>
          </SelectContent>
        </Select>

        <template #end>
          <!-- Sort order toggle -->
          <Button variant="outline" size="icon"
            :aria-label="sortOrder === 'asc' ? 'Sort ascending' : 'Sort descending'"
            :title="sortOrder === 'asc' ? 'Sort ascending' : 'Sort descending'"
            @click="sortOrder = sortOrder === 'asc' ? 'desc' : 'asc'">
            <Icon :name="sortOrder === 'asc' ? 'lucide:arrow-up-narrow-wide' : 'lucide:arrow-down-wide-narrow'" class="w-4 h-4" />
          </Button>

          <ListViewToggle v-model="viewMode" />

          <!-- Clear filters -->
          <Button v-if="searchQuery || selectedType !== 'all' || selectedStyleCategory !== 'all' || selectedBeverage !== 'all'"
            variant="ghost" size="icon" aria-label="Clear filters" title="Clear filters" @click="clearFilters">
            <Icon name="lucide:x" class="w-4 h-4" />
          </Button>
        </template>
      </ListToolbar>
    </template>

    <template #empty-action>
      <Button as-child>
        <NuxtLink to="/recipes/newRecipe">
          <Icon name="lucide:plus" class="mr-2 h-4 w-4" />
          Create First Recipe
        </NuxtLink>
      </Button>
      <Button variant="outline" as-child>
        <NuxtLink to="/library/recipes">Copy a shared recipe</NuxtLink>
      </Button>
    </template>

    <!-- Table View -->
    <Card v-if="viewMode === 'table'">
      <CardContent class="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead class="w-16"></TableHead>
              <TableHead class="cursor-pointer hover:text-foreground" @click="toggleSort('name')">
                <div class="flex items-center gap-1">
                  Name
                  <Icon v-if="sortBy === 'name'" :name="sortOrder === 'asc' ? 'lucide:chevron-up' : 'lucide:chevron-down'" class="w-4 h-4" />
                </div>
              </TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Style</TableHead>
              <TableHead class="text-right">Batch</TableHead>
              <TableHead class="text-right cursor-pointer hover:text-foreground" @click="toggleSort('abv')">
                <div class="flex items-center justify-end gap-1">
                  ABV
                  <Icon v-if="sortBy === 'abv'" :name="sortOrder === 'asc' ? 'lucide:chevron-up' : 'lucide:chevron-down'" class="w-4 h-4" />
                </div>
              </TableHead>
              <TableHead class="text-right cursor-pointer hover:text-foreground" @click="toggleSort('ibu')">
                <div class="flex items-center justify-end gap-1">
                  IBU
                  <Icon v-if="sortBy === 'ibu'" :name="sortOrder === 'asc' ? 'lucide:chevron-up' : 'lucide:chevron-down'" class="w-4 h-4" />
                </div>
              </TableHead>
              <TableHead class="text-right">{{ colourLabel }}</TableHead>
              <TableHead class="text-right">OG</TableHead>
              <TableHead class="w-[100px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="recipe in filteredRecipes" :key="recipe.id" class="hover:bg-muted/50">
              <TableCell class="w-16">
                <!-- Show the recipe's image_url thumbnail when present and loadable.
                     Falls back to BeerGlass if image is missing or fails to
                     load (issue #41). -->
                <div class="w-11 h-11 rounded-md overflow-hidden bg-muted flex items-center justify-center">
                  <img
                    v-if="hasUsableImage(recipe.image_url)"
                    :src="recipe.image_url"
                    :alt="recipe.name"
                    class="w-full h-full object-cover"
                    loading="lazy"
                    @error="markImageFailed(recipe.image_url)"
                  />
                  <BeerGlass v-else :fill-color="recipeDetailSrmColor(recipe.est_color)" :size="44" />
                </div>
              </TableCell>
              <TableCell class="font-medium">
                <NuxtLink :to="`/recipes/${recipe.id}`" class="hover:text-primary hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center">
                  {{ recipe.name }}
                </NuxtLink>
                <p v-if="recipe.brewer" class="text-xs text-muted-foreground">by {{ recipe.brewer }}</p>
                <!-- Who it belongs to on this install (#444), which is a
                     different question from the `brewer` credit above. -->
                <OwnerBadge :owner="recipe.owner" class="text-xs" />
              </TableCell>
              <TableCell>
                <BeverageTypeBadge v-if="showBeverage" :type="recipe.beverage_type" class="mr-1" />
                <Badge v-if="recipe.type" variant="outline" class="text-xs">{{ tx(recipe.type || '') }}</Badge>
              </TableCell>
              <TableCell>
                <span v-if="recipe.style" class="text-sm">{{ getStyleName(recipe.style) }}</span>
                <span v-else class="text-muted-foreground/50 dark:text-muted-foreground text-sm">—</span>
              </TableCell>
              <TableCell class="text-right text-sm">
                {{ formatNumber(recipe.batch_size, 0) }} L
              </TableCell>
              <TableCell class="text-right">
                <span class="font-mono text-sm">{{ formatNumber(recipeDisplayAbv(recipe), 1) }}%</span>
              </TableCell>
              <TableCell class="text-right">
                <span class="font-mono text-sm">{{ formatNumber(recipe.ibu, 0) }}</span>
              </TableCell>
              <TableCell class="text-right">
                <div class="flex items-center justify-end gap-2">
                  <div class="w-4 h-4 rounded" :style="{ backgroundColor: getBeerHexFromColor(recipe.est_color) }" :title="`${formatNumber(storedColourIn(recipe.est_color, colourUnit), 0)} ${colourLabel}`"></div>
                  <span class="font-mono text-sm">{{ formatNumber(storedColourIn(recipe.est_color, colourUnit), 0) }}</span>
                </div>
              </TableCell>
              <TableCell class="text-right">
                <span class="font-mono text-sm">{{ recipeVitals(recipe).og.value?.toFixed(3) ?? '—' }}</span>
              </TableCell>
              <TableCell>
                <RecipeListMenu
                  :recipe="recipe" :blocked="brewBlockedHint(recipe)"
                  @plan="planBatch(recipe)" @edit="router.push(`/recipes/${recipe.id}?edit=1`)"
                  @delete="deleteRecipe(recipe)" />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>

    <!-- Cards View -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      <!-- The whole card opens the recipe: the name's link is stretched over it,
           and the three dots lie above it. -->
      <Card
        v-for="recipe in filteredRecipes" :key="recipe.id"
        class="relative transition-colors hover:border-primary has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring"
        :style="glassLight(recipe.est_color)" :data-testid="`recipe-card-${recipe.id}`">
        <CardHeader class="pb-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-center gap-3">
              <!-- Same image-vs-icon fallback as the table view above (issue #41). -->
              <div class="w-12 h-12 rounded-md overflow-hidden bg-muted flex items-center justify-center shrink-0">
                <img
                  v-if="hasUsableImage(recipe.image_url)"
                  :src="recipe.image_url"
                  :alt="recipe.name"
                  class="w-full h-full object-cover"
                  loading="lazy"
                  @error="markImageFailed(recipe.image_url)"
                />
                <BeerGlass v-else :fill-color="recipeDetailSrmColor(recipe.est_color)" :size="48" />
              </div>
              <div class="min-w-0">
                <CardTitle class="line-clamp-2 break-words text-lg leading-snug">
                  <NuxtLink
                    :to="`/recipes/${recipe.id}`"
                    class="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                    {{ recipe.name }}
                  </NuxtLink>
                </CardTitle>
                <CardDescription v-if="recipe.style" class="text-sm">{{ getStyleName(recipe.style) }}</CardDescription>
                <OwnerBadge :owner="recipe.owner" class="text-xs" />
              </div>
            </div>
            <RecipeListMenu
              class="relative z-10 -mr-2 -mt-2" :recipe="recipe" :blocked="brewBlockedHint(recipe)"
              @plan="planBatch(recipe)" @edit="router.push(`/recipes/${recipe.id}?edit=1`)"
              @delete="deleteRecipe(recipe)" />
          </div>
        </CardHeader>
        <CardContent class="space-y-4">
          <div v-if="recipe.type || showBeverage" class="flex flex-wrap gap-1">
            <Badge v-if="recipe.type" variant="outline" class="text-xs">{{ tx(recipe.type || '') }}</Badge>
            <BeverageTypeBadge v-if="showBeverage" :type="recipe.beverage_type" />
          </div>
          <div class="grid grid-cols-4 gap-2 text-center">
            <div>
              <p class="text-xs text-muted-foreground">ABV</p>
              <p class="font-semibold text-sm">{{ formatNumber(recipeDisplayAbv(recipe), 1) }}%</p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">IBU</p>
              <p class="font-semibold text-sm">{{ formatNumber(recipe.ibu, 0) }}</p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">{{ colourLabel }}</p>
              <p class="font-semibold text-sm">{{ formatNumber(storedColourIn(recipe.est_color, colourUnit), 0) }}</p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">OG</p>
              <p class="font-semibold text-sm">{{ recipeVitals(recipe).og.value?.toFixed(3) ?? '—' }}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </ListPage>
</template>
