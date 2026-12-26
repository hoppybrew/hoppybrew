/** The phone's menu is a dialog: focus goes in, stays in and comes back (#160). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import Sidebar from '@/components/Sidebar/index.vue'

const mountIt = () =>
  mount(Sidebar, {
    attachTo: document.body,
    global: {
      stubs: {
        SidebarMenu: { template: '<nav><a href="/recipes">Recipes</a></nav>' },
        NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        LogoName: true, AiChatButton: true, Icon: true,
      },
      mocks: { process: { client: true } },
    },
  })
const menu = () => document.querySelector<HTMLElement>('[data-testid="phone-menu"]')
const settle = async () => {
  await flushPromises()
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve))
}

describe('the menu on a phone', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('takes the focus, closes on Escape and gives the focus back', async () => {
    const page = mountIt()
    const button = page.get<HTMLButtonElement>('[data-testid="app-bar-menu"]')
    expect(button.attributes('aria-expanded')).toBe('false')

    button.element.focus()
    await button.trigger('click')
    await settle()
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(menu()?.getAttribute('role')).toBe('dialog')
    expect(document.getElementById(menu()!.getAttribute('aria-labelledby')!)?.textContent).toBe('Menu')
    expect(menu()!.contains(document.activeElement)).toBe(true)

    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(button.element)
    page.unmount()
  })

  it('closes when the screen becomes wide enough for the sidebar', async () => {
    let tell = (_event: { matches: boolean }) => {}
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_kind: string, listener: typeof tell) => { tell = listener },
      removeEventListener: () => {},
    }))
    const page = mountIt()
    await page.get('[data-testid="app-bar-menu"]').trigger('click')
    await settle()
    expect(menu()).not.toBeNull()
    tell({ matches: true })
    await settle()
    expect(menu()).toBeNull()
    page.unmount()
  })
})
