<script setup lang="ts">
/**
 * A flavour's card over the page: a sheet on a phone, a box on a desktop.
 * `v-model:flavour` is the key shown, null when closed; a link inside the card
 * moves it to the next flavour, or to the same one in another drink. The slot,
 * above the card, gets the flavour shown: what the page knows about it here
 * ("Why expected here"). It is gone while the card is about another drink.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import FlavourCard from '@/components/flavour/FlavourCard.vue'
import { useDialogFocusReturn } from '@/composables/useDialogFocusReturn'
import { flavourByKey, type FlavourDrink } from '@/lib/flavours'

const { drink = 'beer' } = defineProps<{
  /** The drink it is about; from the card one can look at the others. */
  drink?: FlavourDrink
}>()
const key = defineModel<string | null>('flavour', { default: null })
/** Another drink that was chosen on the card. */
const other = ref<FlavourDrink | null>(null)
const flavour = computed(() => flavourByKey(key.value, other.value ?? drink))

const { rememberOpener, returnFocus } = useDialogFocusReturn()
const top = ref<HTMLElement | null>(null)
watch(
  key,
  async (now, before) => {
    if (now && !before) {
      other.value = null
      rememberOpener()
    }
    // The next card starts at its top, not where the last one was scrolled to.
    if (now && before) {
      await nextTick()
      top.value?.scrollIntoView?.({ block: 'end' })
    }
  },
  { flush: 'sync', immediate: true }
)
</script>

<template>
  <Dialog :open="!!flavour" @update:open="(open: boolean) => { if (!open) key = null }">
    <DialogContent
      v-if="flavour"
      class="sm:max-h-[90dvh] sm:max-w-xl sm:overflow-y-auto"
      data-testid="flavour-dialog"
      @close-auto-focus="returnFocus"
    >
      <DialogHeader>
        <span ref="top" class="block h-0" aria-hidden="true" />
        <DialogTitle>{{ flavour.name }}</DialogTitle>
        <DialogDescription class="sr-only">What this flavour is, where it comes from and what to do about it.</DialogDescription>
      </DialogHeader>
      <slot v-if="!other || other === drink" :flavour="flavour" />
      <FlavourCard :flavour="flavour" @open="key = $event" @drink="other = $event" />
    </DialogContent>
  </Dialog>
</template>
