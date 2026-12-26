<script setup lang="ts">
/**
 * Receive all (#129): every line of the order that is still open, with what
 * goes into stock and at what price, before anything is written. The open
 * state is the page's (`v-model:open`); Receive is an event.
 */
import type { ReceiveAllLine } from '~/composables/shoppingList'
import { formatShoppingListCurrency } from '~/composables/shoppingList'
import { plural } from '~/lib/plural'

defineProps<{ lines: ReceiveAllLine[]; busy: boolean }>()

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{ submit: [] }>()
</script>

<template>
    <Dialog v-model:open="open">
        <DialogContent class="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
                <DialogTitle>Receive all</DialogTitle>
                <DialogDescription>
                    Everything that is still open goes into stock with the ordered quantities. Did only a part arrive? Then receive those lines one by one.
                </DialogDescription>
            </DialogHeader>
            <ul class="divide-y text-sm" data-testid="receive-all-lines">
                <li v-for="line in lines" :key="line.id" class="flex items-baseline justify-between gap-3 py-2">
                    <span class="min-w-0 break-words font-medium">{{ line.name }}</span>
                    <span class="shrink-0 text-right">
                        <span v-if="!line.form" class="text-muted-foreground">Not stock: marked received</span>
                        <template v-else>
                            {{ line.form.received_quantity }} {{ line.form.unit }}
                            <span class="block text-xs text-muted-foreground">
                                <template v-if="!line.cost">No price known: goes in at 0</template>
                                <template v-else-if="line.estimated">{{ formatShoppingListCurrency(line.cost) }}, estimated</template>
                                <template v-else>{{ formatShoppingListCurrency(line.cost) }}</template>
                            </span>
                        </template>
                    </span>
                </li>
            </ul>
            <DialogFooter>
                <Button variant="outline" :disabled="busy" @click="open = false">Cancel</Button>
                <Button :disabled="busy || !lines.length" data-testid="receive-all-submit" @click="emit('submit')">
                    <Icon name="lucide:circle-check" class="w-4 h-4 mr-2" />
                    {{ busy ? 'Receiving...' : `Receive ${plural(lines.length, 'item')}` }}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
</template>
