<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  DialogClose, DialogContent, DialogPortal, DialogRoot, DialogTitle, DialogTrigger,
} from 'radix-vue'

const route = useRoute()
const open = ref(false)
const { collapsed } = useSidebar()
// Whether the app-wide banner (#433) is showing. It is sticky at the top too;
// while it is up the phone bar stays in the flow under it instead of sliding
// beneath it, so the menu button is never covered (the reason #433 put the
// banner in the flow in the first place).
const apiNotice = useApiNotice()

// Close the mobile overlay on ANY navigation. The nav items are <NuxtLink>s, so
// there is no reliable per-link click event to hook (the previous @link-clicked
// contract was never emitted, so the menu stayed open over the page). Watching
// the route closes it however navigation happens (tap, back/forward, redirect).
// See #299.
watch(() => route.fullPath, () => {
  open.value = false
})

// Lock body scroll while the full-screen overlay is open so the page behind it
// doesn't scroll under the menu.
watch(open, (isOpen) => {
  if (process.client) {
    document.body.style.overflow = isOpen ? 'hidden' : ''
  }
})

// A tablet turned on its side gets the sidebar instead. The menu must not stay
// open unseen, holding the focus and the page behind it.
let wide
const closeWhenWide = (event) => {
  if (event.matches) open.value = false
}
onMounted(() => {
  wide = window.matchMedia?.('(min-width: 1024px)')
  wide?.addEventListener?.('change', closeWhenWide)
})
onBeforeUnmount(() => wide?.removeEventListener?.('change', closeWhenWide))
</script>

<template>
  <!--
    Sticky on both sizes, so the way around the app is in reach however far
    down a page is scrolled:
    - phone: a one-line bar (48px) pinned to the top;
    - desktop: the sidebar itself, the height of the window, with its own
      scroll if the menu is taller than that.
    The root is the layout's flex/grid item, so it is the element that has to
    be sticky; a sticky child of it would only stick within its own height.

    `dark` on the menu itself: it is stout in the light theme too
    (docs/colours.md), so everything in it reads the dark colours.
  -->
  <div
    class="dark z-30 bg-card text-foreground lg:sticky lg:top-0 lg:h-[100dvh] lg:shrink-0 print:hidden"
    :class="apiNotice.showing.value ? '' : 'sticky top-0'"
    data-testid="app-sidebar"
  >
    <div
      class="flex items-center justify-between w-full h-12 px-4 border-b border-border lg:hidden"
      data-testid="app-bar"
    >
      <!-- Both bar controls are 40px tall: the bar is the phone's way around
           the app, so it must be easy to hit with a thumb (#180). -->
      <NuxtLink to="/dashboard" class="flex items-center gap-2 h-10" aria-label="HoppyBrew home">
        <img src="/logo-mark.svg" alt="" class="w-7 h-7 rounded-md" data-testid="app-bar-mark">
        <LogoName class="h-5" />
      </NuxtLink>
      <AiChatButton bar class="ml-auto mr-1" />
      <!-- A dialog that fills the screen (#160): it takes the focus, keeps it,
           closes on Escape and gives it back to this button. In a portal, so
           the sticky bar's stacking context cannot put anything on the page
           above it. -->
      <DialogRoot v-model:open="open">
        <DialogTrigger
          class="flex items-center justify-center h-10 w-10 -mr-2 rounded-md hover:bg-accent"
          aria-label="Open menu"
          data-testid="app-bar-menu"
        >
          <Icon size="28" name="lucide:menu" />
        </DialogTrigger>
        <DialogPortal>
          <DialogContent
            class="dark bg-card text-foreground fixed inset-0 z-[999] w-full h-[100dvh] overflow-y-auto focus:outline-none lg:hidden"
            :aria-describedby="undefined"
            data-testid="phone-menu"
          >
            <DialogTitle class="sr-only">Menu</DialogTitle>
            <DialogClose
              class="absolute z-50 right-2 top-2 flex items-center justify-center h-10 w-10 rounded-md hover:bg-accent"
              aria-label="Close menu"
            >
              <Icon size="30" name="lucide:x" />
            </DialogClose>
            <SidebarMenu />
          </DialogContent>
        </DialogPortal>
      </DialogRoot>
    </div>
    <div
      class="hidden lg:flex h-full flex-col border-r border-border transition-[width] duration-200"
      :class="collapsed ? 'w-16' : 'w-64'"
      data-testid="desktop-sidebar"
      :data-collapsed="collapsed ? 'true' : 'false'"
    >
      <SidebarMenu :rail="collapsed" collapsible />
    </div>
  </div>
</template>
