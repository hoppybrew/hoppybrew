<script setup lang="ts" generic="T extends { id?: number | string; name: string }">
/**
 * Fermentation, mash and water profiles sorted by what they do to the beer
 * (#209): a card per kind with one sentence on the result, and a row per
 * profile with its picture. The whole row opens it; the rest is in the three
 * dots.
 */
import { onMounted } from 'vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCurrentUser } from '@/composables/useCurrentUser'

export interface ProfileRow<P> {
  profile: P
  /** Its figures in one line: "19 → 3 °C · 9 days". */
  figures: string
  badges?: string[]
  /** What it is (nearly) the same as. */
  same?: string
  description?: string | null
  /** The app's own: to look at, not to change. */
  locked?: boolean
}

defineProps<{
  groups: { kind: string; title: string; result: string; rows: ProfileRow<T>[] }[]
  /** The page a row opens. Without it the list says `open` and `edit`. */
  link?: (profile: T) => string
}>()
defineEmits<{ open: [profile: T]; edit: [profile: T]; delete: [profile: T] }>()
defineSlots<{ picture(props: { profile: T; kind: string }): unknown }>()

const NAME =
  'text-left font-medium [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring'

const { readOnly, load } = useCurrentUser()
onMounted(() => { load() })
</script>

<template>
  <div class="space-y-6">
    <Card v-for="group in groups" :key="group.kind" class="overflow-hidden" data-testid="profile-kind" :data-kind="group.kind">
      <CardHeader>
        <h2 class="text-ha-xl font-semibold leading-none tracking-tight">{{ group.title }}</h2>
        <p class="max-w-prose text-sm text-muted-foreground">{{ group.result }}</p>
      </CardHeader>
      <ul class="divide-y border-t">
        <li
          v-for="row in group.rows" :key="row.profile.id" data-testid="profile-row"
          class="relative flex items-center gap-4 px-4 py-3 hover:bg-muted/50"
        >
          <div class="w-20 shrink-0 sm:w-40"><slot name="picture" :profile="row.profile" :kind="group.kind" /></div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <!-- Its hit area is the whole row. -->
              <NuxtLink v-if="link" :to="link(row.profile)" :class="NAME" data-testid="profile-open">{{ row.profile.name }}</NuxtLink>
              <button v-else type="button" :class="NAME" data-testid="profile-open" @click="$emit('open', row.profile)">{{ row.profile.name }}</button>
              <Badge v-for="badge in row.badges" :key="badge" variant="outline">{{ badge }}</Badge>
            </div>
            <p class="text-sm text-muted-foreground">{{ row.figures }}</p>
            <p v-if="row.description" class="line-clamp-2 text-sm text-muted-foreground">{{ row.description }}</p>
            <p v-if="row.same" class="text-sm" data-testid="profile-same">{{ row.same }}</p>
          </div>
          <DropdownMenu v-if="!readOnly && !row.locked">
            <DropdownMenuTrigger as-child>
              <Button
                :aria-label="`Actions: ${row.profile.name}`" variant="ghost" size="icon" class="relative z-10 shrink-0"
                data-testid="profile-menu">
                <Icon name="mdi:dots-vertical" class="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem v-if="link" as-child>
                <NuxtLink :to="link(row.profile)" data-testid="profile-edit">
                  <Icon name="lucide:pencil" class="mr-2 h-4 w-4" />
                  Edit
                </NuxtLink>
              </DropdownMenuItem>
              <DropdownMenuItem v-else data-testid="profile-edit" @click="$emit('edit', row.profile)">
                <Icon name="lucide:pencil" class="mr-2 h-4 w-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                class="text-destructive focus:text-destructive" data-testid="profile-delete" @click="$emit('delete', row.profile)">
                <Icon name="lucide:trash-2" class="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      </ul>
    </Card>
  </div>
</template>
