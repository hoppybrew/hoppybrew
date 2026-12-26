<script setup lang="ts">
/**
 * The three dots of one recipe in the recipe list, on its card and in its row.
 * Always on screen: nothing in the lists waits for the mouse to appear.
 */
import { onMounted } from 'vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCurrentUser } from '@/composables/useCurrentUser'
import type { Recipe } from '@/types/recipe'

// The menu itself draws nothing, so a class from outside goes on the button.
defineOptions({ inheritAttrs: false })
defineProps<{
  recipe: Recipe
  /** Why no batch can be made of it yet, or '' (lib/beverageTypes.ts). */
  blocked?: string
}>()
defineEmits<{ plan: []; edit: []; delete: [] }>()

// Everything in it changes something, so a viewer gets no menu.
const { canWrite, load } = useCurrentUser()
onMounted(() => { load() })
</script>

<template>
  <DropdownMenu v-if="canWrite">
    <DropdownMenuTrigger as-child>
      <Button
        :aria-label="`Actions: ${recipe.name}`" variant="ghost" size="icon" class="shrink-0" v-bind="$attrs"
        :data-testid="`recipe-menu-${recipe.id}`">
        <Icon name="mdi:dots-vertical" class="h-5 w-5" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem
        v-if="blocked" disabled class="flex-col items-start gap-0.5" :data-testid="`plan-batch-blocked-${recipe.id}`">
        <span class="flex items-center">
          <Icon name="lucide:clipboard-list" class="mr-2 h-4 w-4" />
          Plan a batch
        </span>
        <span class="text-xs">{{ blocked }}</span>
      </DropdownMenuItem>
      <DropdownMenuItem v-else :data-testid="`plan-batch-${recipe.id}`" @click="$emit('plan')">
        <Icon name="lucide:clipboard-list" class="mr-2 h-4 w-4" />
        Plan a batch
      </DropdownMenuItem>
      <DropdownMenuItem :data-testid="`edit-recipe-${recipe.id}`" @click="$emit('edit')">
        <Icon name="lucide:pencil" class="mr-2 h-4 w-4" />
        Edit Recipe
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        class="text-destructive focus:text-destructive" :data-testid="`delete-recipe-${recipe.id}`"
        @click="$emit('delete')">
        <Icon name="lucide:trash-2" class="mr-2 h-4 w-4" />
        Delete Recipe
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
