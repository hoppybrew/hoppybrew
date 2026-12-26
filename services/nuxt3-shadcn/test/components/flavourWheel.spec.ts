/**
 * The flavour wheel's components: the same flavours in the wheel, the list,
 * the search and the questions, and every one of them usable by keyboard.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import FlavourCard from '@/components/flavour/FlavourCard.vue'
import FlavourFinder from '@/components/flavour/FlavourFinder.vue'
import FlavourList from '@/components/flavour/FlavourList.vue'
import FlavourResults from '@/components/flavour/FlavourResults.vue'
import FlavourWheel from '@/components/flavour/FlavourWheel.vue'
import { flavourByKey, flavourIn, flavoursOf, sourcesOf } from '@/lib/flavours'

const FLAVOURS = flavoursOf('beer')
const FLAVOUR_SOURCES = sourcesOf('beer')

const global = { stubs: { Icon: true } }
const held: VueWrapper<any>[] = []
const show = (component: any, props: Record<string, unknown> = {}) => {
  const wrapper = mount(component, { props, global, attachTo: document.body })
  held.push(wrapper)
  return wrapper
}

beforeEach(() => {
  // No animation: jsdom would have to wait for it.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))
})
afterEach(() => {
  held.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
})

const segment = (wrapper: VueWrapper<any>, id: string) => wrapper.get(`[data-segment="${id}"]`)
const width = (px: number) => vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(px)

describe('the wheel', () => {
  it('has a segment for every flavour, with its verdict in words', () => {
    const wrapper = show(FlavourWheel)
    expect(wrapper.findAll('[data-segment^="flavour:"]')).toHaveLength(FLAVOURS.length)
    expect(segment(wrapper, 'flavour:soapy').attributes('aria-label')).toBe('Soap. A fault')
    // The key names the colours.
    expect(wrapper.findAll('[data-testid="flavour-wheel-sources"] button').map((button) => button.text())).toEqual(FLAVOUR_SOURCES.map((source) => source.name))
  })

  it('zooms into a source and back, and opens a flavour', async () => {
    const wrapper = show(FlavourWheel)
    await segment(wrapper, 'source:faults').trigger('click')
    expect(wrapper.emitted('update:zoom')?.at(-1)).toEqual(['faults'])
    const inside = FLAVOURS.filter((flavour) => flavour.sourceKey === 'faults')
    expect(wrapper.findAll('[data-segment^="flavour:"]')).toHaveLength(inside.length)

    await segment(wrapper, 'flavour:soapy').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['soapy']])
    await wrapper.get('[data-testid="flavour-wheel-back"]').trigger('click')
    expect(wrapper.emitted('update:zoom')?.at(-1)).toEqual([null])
  })

  it('zooms first on a phone, where a segment is too thin to aim at', async () => {
    const spy = width(308)
    const wrapper = show(FlavourWheel)
    await nextTick()
    await segment(wrapper, 'flavour:soapy').trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
    await segment(wrapper, 'flavour:soapy').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['soapy']])
    spy.mockRestore()
  })

  it('is one tab stop, and the arrow keys do the rest', async () => {
    const wrapper = show(FlavourWheel)
    const focused = () => (document.activeElement as HTMLElement | SVGElement).getAttribute('data-segment')
    const press = async (key: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await nextTick()
      await nextTick()
    }
    expect(wrapper.findAll('svg [tabindex="0"]')).toHaveLength(1)
    ;(segment(wrapper, 'source:malt').element as SVGElement).focus()
    await press('ArrowLeft')
    expect(focused()).toBe(`source:${FLAVOUR_SOURCES.at(-1)!.key}`)
    await press('ArrowRight')
    await press('ArrowUp')
    expect(focused()).toBe('group:malt/toast')
    await press('ArrowUp')
    await press('Enter')
    expect(wrapper.emitted('select')).toHaveLength(1)

    ;(segment(wrapper, 'source:hops').element as SVGElement).focus()
    await press('Enter')
    expect(focused()).toMatch(/^flavour:/)
    // Escape goes back to where the zoom started, not to nowhere.
    await press('Escape')
    expect(focused()).toBe('source:hops')
  })
})

describe('a wheel of another drink', () => {
  it.each(['cider', 'wine', 'whisky'] as const)('has the flavours of %s, and lights only those', (drink) => {
    const keys = flavoursOf(drink).map((flavour) => flavour.key)
    const wrapper = show(FlavourWheel, { drink, expected: { [keys[0]]: 'clear', skunk: 'strong' } })
    expect(wrapper.findAll('[data-segment^="flavour:"]')).toHaveLength(keys.length)
    expect(wrapper.findAll('[data-testid="flavour-lit"]')).toHaveLength(1)
    expect(show(FlavourList, { drink }).findAll('[data-testid^="flavour-row-"]')).toHaveLength(keys.length)
  })
})

describe('the list', () => {
  it('has every flavour of the wheel, the faults first and open', async () => {
    const wrapper = show(FlavourList)
    expect(wrapper.findAll('[data-testid^="flavour-row-"]')).toHaveLength(FLAVOURS.length)
    const first = wrapper.find('[data-testid^="flavour-source-"]')
    expect(first.attributes('data-testid')).toBe('flavour-source-faults')
    expect(first.attributes('aria-expanded')).toBe('true')
    await wrapper.get('[data-testid="flavour-row-soapy"]').trigger('click')
    expect(wrapper.emitted('open')).toEqual([['soapy']])
  })
})

describe('the search', () => {
  it('looks on the other wheels, and says which drink it is from', () => {
    const wrapper = show(FlavourResults, { query: 'petrol', drink: 'beer' })
    expect(wrapper.get('[role="status"]').text()).toContain('found in another one')
    expect(wrapper.get('[data-testid="flavour-row-petrol"]').text()).toContain('(Wine)')
  })

  it('finds everyday words and says so when there is nothing', async () => {
    const wrapper = show(FlavourResults, { query: 'nail polish' })
    expect(wrapper.find('[data-testid^="flavour-row-"]').attributes('data-testid')).toBe('flavour-row-nail-polish')
    await wrapper.setProps({ query: 'zzzz' })
    expect(wrapper.find('[data-testid^="flavour-row-"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('zzzz')
  })
})

describe('the questions', () => {
  it('end in flavours, and an answer can be taken back', async () => {
    const wrapper = show(FlavourFinder)
    const question = wrapper.get('h2').text()
    let steps = 0
    while (wrapper.find('[data-testid="finder-answer"]').exists()) {
      await wrapper.get('[data-testid="finder-answer"]').trigger('click')
      steps += 1
      expect(steps).toBeLessThanOrEqual(4)
    }
    expect(wrapper.findAll('[data-testid^="flavour-row-"]').length).toBeGreaterThan(0)
    await wrapper.get('[aria-label="Your answers"] button').trigger('click')
    expect(wrapper.get('h2').text()).toBe(question)
  })
})

describe('the card', () => {
  it('of soap warns about cleaner and says what to do, now and next time', () => {
    const text = show(FlavourCard, { flavour: flavourByKey('soapy') }).text()
    for (const part of ['Is it safe?', 'do not drink it', 'Does it go away?', 'What to do now', 'Next time']) expect(text).toContain(part)
  })

  it('says what the flavour is in another drink, and goes there', async () => {
    const wrapper = show(FlavourCard, { flavour: flavourIn('butter', 'wine') })
    expect(wrapper.get('[data-testid="flavour-verdict"]').text()).toBe('Welcome')
    expect(wrapper.get('[data-testid="flavour-note"]').text()).toContain('chardonnay')
    expect(wrapper.text()).not.toContain('Is it safe?')
    const beer = wrapper.get('[data-testid="flavour-in-beer"]')
    expect(beer.text()).toContain('A fault')
    await beer.trigger('click')
    expect(wrapper.emitted('drink')).toEqual([['beer']])
    expect(show(FlavourCard, { flavour: flavourByKey('petrol') }).find('[data-testid="flavour-elsewhere"]').exists()).toBe(false)
  })

  it('of a welcome flavour has no trouble to tell', () => {
    expect(show(FlavourCard, { flavour: flavourByKey('biscuit') }).text()).not.toContain('Is it safe?')
  })
})
