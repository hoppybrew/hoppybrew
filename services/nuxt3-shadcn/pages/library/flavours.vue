<script setup lang="ts">
/**
 * Library - Flavour Wheel: learn to name what you taste.
 *
 * Beer, cider, wine and whisky each have a wheel (lib/flavours), with how to
 * taste that drink under it. Every wheel has four ways in: the wheel, the same thing
 * as a list, a search box that knows everyday words, and a few questions for
 * "I can't name it". On a wide screen the card opens beside them; on a narrow
 * one it opens over the page.
 *
 * The drink and the open card are in the URL (`?drink=wine&flavour=butter`), so
 * they can be linked to. A
 * phone starts with the list, where every name is readable; the choice is
 * remembered.
 *
 * Nothing here is fetched: the content is part of the app and works offline.
 */
import { computed, ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { Icon } from '#components'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import FlavourCard from '@/components/flavour/FlavourCard.vue'
import FlavourCardDialog from '@/components/flavour/FlavourCardDialog.vue'
import FlavourFinder from '@/components/flavour/FlavourFinder.vue'
import FlavourList from '@/components/flavour/FlavourList.vue'
import FlavourResults from '@/components/flavour/FlavourResults.vue'
import FlavourWheel from '@/components/flavour/FlavourWheel.vue'
import ListPageHeader from '@/components/list/ListPageHeader.vue'
import ListToolbar from '@/components/list/ListToolbar.vue'
import ListViewToggle from '@/components/list/ListViewToggle.vue'
import type { ListViewOption } from '@/components/list/listViewOptions'
import { useViewMode } from '@/composables/useViewMode'
import { DRINKS, FLAVOUR_DRINKS, drinkOf, flavourByKey, flavourIn, flavoursOf, type FlavourDrink } from '@/lib/flavours'
import { tx } from '@/lib/translate'

definePageMeta({ layout: 'default' })

type View = 'wheel' | 'list'
const VIEWS: ListViewOption<View>[] = [
  { value: 'wheel', icon: 'lucide:chart-pie', label: tx('Wheel') },
  { value: 'list', icon: 'lucide:list', label: tx('List') },
]

const roomy = useMediaQuery('(min-width: 640px)')
/** Wide enough for the card beside the wheel. */
const wide = useMediaQuery('(min-width: 1024px)')
const view = useViewMode<View>('flavours', roomy.value ? 'wheel' : 'list', ['wheel', 'list'])

const search = ref('')
const finding = ref(false)
const zoom = ref<string | null>(null)

const route = useRoute()
const router = useRouter()
const inUrl = (name: string) => {
  const value = route.query[name]
  return Array.isArray(value) ? value[0] : value
}
/** The drink and the open card, changed together: beer and no card are not written. */
function show(drink: FlavourDrink, key: string | null) {
  const { flavour: _flavour, drink: _drink, ...rest } = route.query
  router.replace({ query: { ...rest, ...(drink === 'beer' ? {} : { drink }), ...(key ? { flavour: key } : {}) } })
}
const drink = computed(() => drinkOf(inUrl('drink')))
const selected = computed<string | null>({
  get: () => flavourByKey(inUrl('flavour'))?.key ?? null,
  set: (key) => show(drink.value, key),
})
const flavour = computed(() => flavourByKey(selected.value, drink.value))
/** Another wheel, with the card still open when that drink has the flavour too. */
function pour(next: FlavourDrink) {
  zoom.value = null
  show(next, flavourIn(selected.value, next) ? selected.value : null)
}
const overlay = computed({
  get: () => (wide.value ? null : selected.value),
  set: (key) => {
    selected.value = key
  },
})
const select = (key: string) => {
  selected.value = key
}
</script>

<template>
  <div class="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
    <ListPageHeader title="Flavour Wheel" icon="lucide:chart-pie">
      <template #meta>
        <p class="text-sm text-muted-foreground">
          Learn to name what you taste in beer, cider, wine and whisky, where it comes from, and what to do if it should not be there.
        </p>
      </template>
    </ListPageHeader>

    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Which drink?">
      <Button
        v-for="one in FLAVOUR_DRINKS"
        :key="one"
        type="button"
        class="h-11"
        :variant="drink === one ? 'default' : 'outline'"
        :aria-pressed="drink === one"
        :data-testid="`flavours-of-${one}`"
        @click="pour(one)"
      >
        <Icon :name="DRINKS[one].icon" class="mr-2 h-4 w-4" aria-hidden="true" />
        {{ DRINKS[one].name }}
      </Button>
    </div>

    <ListToolbar v-model:search="search" placeholder="Butter, soap, nail polish, banana..." search-label="Search flavours">
      <template #end>
        <Button
          type="button"
          variant="outline"
          class="flex-1 sm:flex-none"
          :aria-pressed="finding"
          data-testid="open-finder"
          @click="finding = !finding; search = ''"
        >
          <Icon name="lucide:circle-help" class="mr-2 h-4 w-4" aria-hidden="true" />
          I can't name it
        </Button>
        <ListViewToggle v-model="view" :options="VIEWS" />
      </template>
    </ListToolbar>

    <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div class="min-w-0 space-y-4">
        <Card>
          <CardContent class="p-2 sm:p-4">
            <FlavourResults v-if="search.trim()" :drink="drink" :query="search" :active="selected" @open="select" />
            <FlavourFinder v-else-if="finding" :key="drink" :drink="drink" :active="selected" @open="select" @close="finding = false" />
            <FlavourWheel v-else-if="view === 'wheel'" :key="drink" v-model:zoom="zoom" :drink="drink" :selected="selected" @select="select" />
            <FlavourList v-else :key="drink" :drink="drink" :active="selected" @open="select" />
          </CardContent>
        </Card>

        <Card data-testid="how-to-taste">
          <CardHeader class="p-4 pb-2">
            <CardTitle class="text-base">{{ DRINKS[drink].howTo }}</CardTitle>
          </CardHeader>
          <CardContent class="p-4 pt-0">
            <ol class="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <li v-for="(step, i) in DRINKS[drink].steps" :key="step.title">
                <h3 class="font-semibold"><span class="tabular-nums text-muted-foreground">{{ i + 1 }}.</span> {{ step.title }}</h3>
                <p class="text-muted-foreground">{{ step.text }}</p>
              </li>
            </ol>
          </CardContent>
        </Card>
      </div>

      <!-- The card, beside the wheel and always in sight. -->
      <aside v-if="wide" class="sticky top-4 max-h-[calc(100dvh-6rem)] overflow-y-auto" aria-live="polite" data-testid="flavour-panel">
        <Card>
          <template v-if="flavour">
            <CardHeader class="flex-row items-start justify-between gap-2 space-y-0 p-4 pb-2">
              <CardTitle class="text-lg">{{ flavour.name }}</CardTitle>
              <Button type="button" variant="ghost" size="icon" class="-mr-2 -mt-2 h-8 w-8 shrink-0" aria-label="Close this card" @click="selected = null">
                <Icon name="lucide:x" class="h-4 w-4" aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent class="p-4 pt-0">
              <FlavourCard :flavour="flavour" @open="select" @drink="pour" />
            </CardContent>
          </template>
          <CardContent v-else class="space-y-3 p-4 text-sm" data-testid="flavour-intro">
            <h2 class="text-base font-semibold">How to use it</h2>
            <p>There are {{ flavoursOf(drink).length }} flavours on this wheel. Pick one, and its card opens here.</p>
            <p>Start in the middle, and move outwards until a word fits. Most of what we call taste is smell, so breathe out through your nose after a sip.</p>
            <p>The same flavour can be right in one drink and a fault in another. Its card says what it means in each.</p>
            <p class="text-muted-foreground">Nobody is born with this. Smelling real butter, cloves or a green apple next to your glass is good practice.</p>
          </CardContent>
        </Card>
      </aside>
    </div>

    <FlavourCardDialog v-model:flavour="overlay" :drink="drink" />
  </div>
</template>
