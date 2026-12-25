/** The square for the phone's camera, and the way in and out of the made-up brewery. */
import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import OnYourPhone from '@/components/dashboard/OnYourPhone.vue'
import GettingStartedCard from '@/components/dashboard/GettingStartedCard.vue'
import MadeUpBreweryCard from '@/components/dashboard/MadeUpBreweryCard.vue'
import { reply, serve } from '../utils/aiChatApi'

const options = { global: { stubs: { Icon: true } } }

describe('the square', () => {
  it('holds the address this page was opened by', () => {
    const w = mount(OnYourPhone, { ...options, props: { at: 'http://192.168.1.20:3010/dashboard?x=1' } })
    expect(w.get('[data-testid="phone-square"]').attributes('aria-label')).toBe('http://192.168.1.20:3010')
    // A white edge all around, or a camera does not find it.
    const path = w.get('path').attributes('d')!
    expect(path).not.toMatch(/M[012] /)
    expect(path.startsWith('M3 3h1')).toBe(true)
  })

  it.each(['http://localhost:3010', 'http://127.0.0.1:3010', 'http://[::1]:3010'])(
    'is not for %s, which is another place on a phone', (at) => {
      const w = mount(OnYourPhone, { ...options, props: { at } })
      expect(w.find('[data-testid="phone-square"]').exists()).toBe(false)
      expect(w.text()).toContain('such as http://192.168.1.20:3010')
    }
  )
})

describe('the made-up brewery', () => {
  let w: ReturnType<typeof mount> | undefined
  afterEach(() => w?.unmount())

  it('comes with a button for an administrator', async () => {
    serve({ 'POST /demo': () => reply(null, 204) })
    w = mount(GettingStartedCard, { ...options, props: { mayAddDemo: true } })
    await w.get('[data-testid="getting-started-demo"]').trigger('click')
    await flushPromises()
    expect(w.emitted('added')).toHaveLength(1)
    w.unmount()
    w = mount(GettingStartedCard, options)
    expect(w.find('[data-testid="getting-started-demo"]').exists()).toBe(false)
  })

  it('goes after a question, or says why not', async () => {
    let works = false
    serve({ 'DELETE /demo': () => (works ? reply(null, 204) : reply({ detail: 'Not enough permissions' }, 403)) })
    w = mount(MadeUpBreweryCard, { ...options, attachTo: document.body })
    const remove = async () => {
      await w!.get('[data-testid="made-up-brewery-remove"]').trigger('click')
      await flushPromises()
      document.querySelector<HTMLElement>('[data-testid="made-up-brewery-confirm"]')!.click()
      await flushPromises()
    }
    await remove()
    expect(w.get('[role="alert"]').text()).toBe('Not enough permissions')
    expect(w.emitted('removed')).toBeUndefined()
    works = true
    await remove()
    expect(w.emitted('removed')).toHaveLength(1)
  })
})
