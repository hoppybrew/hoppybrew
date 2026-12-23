/**
 * The expected flavours of a beer on screen: lit on the wheel, listed with
 * their reasons, and held next to what was tasted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import BatchFlavourView from '@/components/batch/BatchFlavourView.vue'
import FermentationTracker from '@/components/batch/FermentationTracker.vue'
import AgeSlider from '@/components/flavour/AgeSlider.vue'
import ExpectedFlavours from '@/components/flavour/ExpectedFlavours.vue'
import ExpectedFlavoursFold from '@/components/flavour/ExpectedFlavoursFold.vue'
import FlavourWheel from '@/components/flavour/FlavourWheel.vue'
import { DRY_CIDER, HAZY_IPA, PALE_ALE } from '../fixtures/expectedFlavourBeers'
import { specGlobals } from '../utils/specGlobals'

vi.mock('@/lib/echarts', () => ({ drawChart: () => ({ destroy: () => {}, setOption: () => {} }) }))

const held: VueWrapper<any>[] = []
const show = (component: any, props: Record<string, unknown> = {}, slots = {}) => {
  const wrapper = mount(component, { props, slots, global: { stubs: { Icon: true } }, attachTo: document.body })
  held.push(wrapper)
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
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

describe('the wheel of one beer', () => {
  it('lights the expected flavours, further out the stronger, and says it in words', () => {
    const wrapper = show(FlavourWheel, { expected: { pine: 'strong', caramel: 'hint' }, tasted: ['pine', 'butter'] })
    expect(wrapper.findAll('[data-testid="flavour-lit"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-testid="flavour-tasted"]')).toHaveLength(2)
    const label = (key: string) => wrapper.get(`[data-segment="flavour:${key}"]`).attributes('aria-label')
    expect(label('pine')).toBe('Pine. Expected: strong. You tasted it')
    expect(label('caramel')).toBe('Caramel. Expected: a hint')
    expect(label('butter')).toContain('Not expected. You tasted it')
    expect(wrapper.get('[data-testid="flavour-wheel-strengths"]').text()).toMatch(/a hint.*clear.*strong/s)
    expect(wrapper.find('[data-testid="flavour-wheel-sources"]').exists()).toBe(false)
  })

  it('is the plain wheel without them', () => {
    const wrapper = show(FlavourWheel, { tasted: ['pine'] })
    for (const id of ['flavour-lit', 'flavour-tasted', 'flavour-wheel-strengths']) expect(wrapper.find(`[data-testid="${id}"]`).exists()).toBe(false)
  })
})

describe('the expected flavours', () => {
  it('are listed with strength and reason, and open the card with why', async () => {
    const wrapper = show(ExpectedFlavours, { input: PALE_ALE })
    expect(wrapper.get('[data-testid="expected-note"]').text()).toBe('An estimate from the recipe. Your beer can taste different.')
    const row = wrapper.get('[data-testid="expected-pine"]')
    expect(row.text()).toMatch(/Pine\s*Clear/)
    expect(row.text()).toContain('added in the last minutes of the boil')
    expect(wrapper.get('[data-testid="not-expected"]').text()).toContain('Not expected: banana and clove.')
    expect(wrapper.find('[data-testid="expected-unknown"]').exists()).toBe(false)
    expect(wrapper.text()).not.toMatch(/\d %|\d\/\d/)

    await row.trigger('click')
    await flushPromises()
    const why = document.body.querySelector('[data-testid="why-expected"]')!
    expect(why.textContent).toContain('Why expected here')
    expect(why.textContent).toContain('added in the last minutes of the boil')
  })

  it('are in three groups once something was tasted', () => {
    const wrapper = show(ExpectedFlavours, { input: PALE_ALE, tasted: [{ key: 'pine' }, { key: 'butter' }, { key: 'from-the-future' }] })
    const group = (key: string) => wrapper.get(`[data-testid="expected-group-${key}"]`)
    expect(group('found').text()).toContain('Expected and found')
    expect(group('found').find('[data-testid="expected-pine"]').exists()).toBe(true)
    expect(group('missed').find('[data-testid="expected-caramel"]').exists()).toBe(true)
    expect(group('surprises').find('[data-testid="expected-butter"]').exists()).toBe(true)
    // A flavour of a newer version has a name and no card.
    expect(group('surprises').get('[data-testid="expected-from-the-future"]').element.tagName).toBe('DIV')
  })

  it('name what is not known, and say so when there is nothing', () => {
    const none = { ...PALE_ALE, fermentables: [], hops: [], yeasts: [], additions: [{ name: 'Dragon scales', grams: 5 }], ibu: null, og: null, fg: null, abv: null }
    const wrapper = show(ExpectedFlavours, { input: none })
    expect(wrapper.find('[data-testid="expected-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="flavour-wheel"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="expected-empty"]').text()).toContain('Not known to HoppyBrew, so not counted: Dragon scales.')
  })

  it('call a cider a cider', () => {
    expect(show(ExpectedFlavours, { input: DRY_CIDER }).get('[data-testid="expected-note"]').text()).toContain('Your cider can')
  })
})

describe('the slider', () => {
  const slider = (day: number, marks = [{ day: 9, label: 'Today' }]) => {
    const wrapper = show(AgeSlider, { day, marks, best: { from: 14, to: 60 }, valueText: 'some day', 'onUpdate:day': (value: number) => wrapper.setProps({ day: value }) })
    return wrapper
  }
  const dayOf = (wrapper: VueWrapper<any>) => wrapper.findComponent(AgeSlider).props('day')
  const drag = (wrapper: VueWrapper<any>, position: number) => {
    const input = wrapper.get<HTMLInputElement>('[data-testid="age-range"]')
    input.element.value = String(position)
    return input.trigger('input')
  }

  it('goes from stop to stop and mark to mark with the arrow keys', async () => {
    const wrapper = slider(0)
    const range = wrapper.get('[data-testid="age-range"]')
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowUp', 'End', 'ArrowRight', 'ArrowLeft', 'Home', 'Tab']) await range.trigger('keydown', { key })
    expect(wrapper.emitted('update:day')!.flat()).toEqual([9, 14, 30, 180, 90, 0])
    expect(range.attributes('aria-valuetext')).toBe('some day')
  })

  it('stops at a place when it is dragged near it, and goes anywhere between', async () => {
    const wrapper = slider(0)
    await drag(wrapper, 21.5)
    expect(dayOf(wrapper)).toBe(14)
    await drag(wrapper, 22)
    // The same day again: the thumb goes back to it.
    expect(wrapper.get<HTMLInputElement>('[data-testid="age-range"]').element.value).toBe('20')
    await drag(wrapper, 50)
    expect(dayOf(wrapper)).toBe(45)
  })

  it('takes more marks than today, as a dated tasting will be', async () => {
    const wrapper = slider(9, [{ day: 9, label: 'Today' }, { day: 5, label: 'Tasted' }])
    await wrapper.get('[data-testid="age-mark-5"]').trigger('click')
    expect(dayOf(wrapper)).toBe(5)
    await wrapper.get('[data-testid="age-stop-180"]').trigger('click')
    expect(dayOf(wrapper)).toBe(180)
  })
})

describe('over time', () => {
  const age = { today: 45, celsius: 20, source: 'batch', bottles: false }
  const text = (wrapper: VueWrapper<any>, id: string) => wrapper.get(`[data-testid="${id}"]`).text()

  it('starts today, and the wheel and the list follow the slider', async () => {
    const wrapper = show(ExpectedFlavours, { input: HAZY_IPA, age })
    expect(text(wrapper, 'expected-note')).toBe('An estimate from the recipe and the age. Your beer can taste different.')
    expect(text(wrapper, 'age-moment')).toBe('Today, about 6 weeks after packaging')
    expect(strength(wrapper, 'tropical')).toBe('Clear')
    await wrapper.get('[data-testid="age-stop-0"]').trigger('click')
    expect(strength(wrapper, 'tropical')).toBe('Strong')
    expect(wrapper.find('[data-testid="age-changes"]').exists()).toBe(false)
    expect(text(wrapper, 'age-best')).toContain('the bubbles build up')
    expect(text(wrapper, 'age-watch')).toBe('May still be there for a while: raw yeast, green apple. The yeast is still cleaning up and sinking.')
    await wrapper.get('[data-testid="age-stop-180"]').trigger('click')
    expect(wrapper.find('[data-testid="expected-tropical"]').exists()).toBe(false)
    expect(wrapper.get('[data-segment="flavour:tropical"]').attributes('aria-label')).not.toContain('Expected: ')
    expect(text(wrapper, 'age-changes')).toMatch(/Faded: mango and pineapple, .* and \d more\. The smell of hops goes first\./)
    expect(text(wrapper, 'age-changes')).toContain('Grown: caramel.')
    expect(text(wrapper, 'age-best')).not.toContain('bubbles')
  })

  it('names what may appear apart from the expected flavours, and opens its card', async () => {
    const wrapper = show(ExpectedFlavours, { input: HAZY_IPA, age })
    expect(text(wrapper, 'age-watch')).toContain('May appear: cardboard')
    expect(wrapper.find('[data-testid="expected-cardboard"]').exists()).toBe(false)
    await wrapper.get('[data-testid="age-watch-cardboard"]').trigger('click')
    await flushPromises()
    const why = document.body.querySelector('[data-testid="why-expected"]')!.textContent
    expect(why).toContain('May appear at this age.')
    expect(why).not.toContain('Why expected here')
  })

  it('compares what was tasted with today, and only there', async () => {
    const wrapper = show(ExpectedFlavours, { input: HAZY_IPA, age: { ...age, today: 180 }, tasted: [{ key: 'tropical' }, { key: 'silky' }] })
    const found = wrapper.get('[data-testid="expected-group-found"]')
    expect(found.get('[data-testid="expected-tropical"]').text()).toContain('Expected when it was fresh')
    expect(found.get('[data-testid="expected-tropical"]').find('[data-testid="flavour-strength"]').exists()).toBe(false)
    await wrapper.get('[data-testid="age-stop-30"]').trigger('click')
    expect(wrapper.find('[data-testid="expected-group-found"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="expected-group-expected"]').exists()).toBe(true)
  })

  it('says which temperature it goes by, and that air cannot be measured', () => {
    const basis = (over: object) => text(show(ExpectedFlavours, { input: HAZY_IPA, age: { ...age, ...over } }), 'age-basis')
    expect(basis({})).toMatch(/^Counted at 20.*C, the storage temperature of this batch\. Air .* cannot measure it\.$/)
    expect(basis({ source: 'reading' })).toContain('the latest reading')
    expect(basis({ source: 'assumed', celsius: 4 })).toMatch(/no storage temperature, so 4.*C is assumed: a keg in a fridge\./)
    expect(basis({ source: 'assumed', bottles: true })).toContain('bottles in a room')
  })

  it('a batch older than the slider starts at the day it was packaged, without Today', () => {
    const wrapper = show(ExpectedFlavours, { input: HAZY_IPA, age: { ...age, today: 400 } })
    expect(text(wrapper, 'age-moment')).toBe('The day it was packaged')
    expect(text(wrapper, 'age-slider')).not.toContain('Today')
    expect(text(wrapper, 'age-basis')).toContain('older than 6 months')
  })

  it('is not there without a packaging date, or without anything to expect', () => {
    expect(show(ExpectedFlavours, { input: HAZY_IPA }).find('[data-testid="flavour-age"]').exists()).toBe(false)
    const nothing = { ...HAZY_IPA, fermentables: [], hops: [], yeasts: [], ibu: null, og: null, fg: null, abv: null }
    expect(show(ExpectedFlavours, { input: nothing, age }).find('[data-testid="flavour-age"]').exists()).toBe(false)
  })
})

describe('folded', () => {
  it('makes nothing until it is opened', async () => {
    const wrapper = show(ExpectedFlavoursFold, { hint: 'What it should taste of.' }, { default: '<p data-testid="inside">wheel</p>' })
    const button = wrapper.get('button')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="inside"]').exists()).toBe(false)
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[data-testid="inside"]').exists()).toBe(true)
  })
})

const WHEAT_BEER = {
  id: 41,
  status: 'conditioning',
  beverage_type: 'beer',
  batch_size: 20,
  conditioning_start_date: '2026-12-14',
  conditioning_temp_c: 3,
  measured_og: 1.05,
  taste_flavours: null as string[] | null,
  fermentation_profile_id: 7 as number | null,
  inventory_fermentables: [{ name: 'Wheat malt', type: 'Grain', amount: 2.5 }, { name: 'Pilsner malt', type: 'Grain', amount: 2.5 }],
  inventory_hops: [],
  inventory_yeasts: [{ name: 'Hefeweizen' }],
  inventory_miscs: [],
}
const answer = (plan: () => unknown) => {
  const fetchMock = vi.fn((url: string) => {
    const body = url.includes('/fermentation/plan') ? plan() : []
    return Promise.resolve({ ok: true, status: 200, statusText: 'OK', json: () => Promise.resolve(body) })
  })
  specGlobals.fetch = fetchMock
  return fetchMock
}
const strength = (wrapper: VueWrapper<any>, key: string) => wrapper.get(`[data-testid="expected-${key}"] [data-testid="flavour-strength"]`).text()

describe('of a batch', () => {
  it('take the temperature the batch was fermented at', async () => {
    const fetchMock = answer(() => ({ steps: [{ temperature_c: 23 }] }))
    const wrapper = show(BatchFlavourView, { batch: WHEAT_BEER })
    expect(strength(wrapper, 'banana')).toBe('Clear')
    await flushPromises()
    expect(strength(wrapper, 'banana')).toBe('Strong')
    expect(strength(wrapper, 'clove')).toBe('A hint')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('do without it when there is no plan, or no connection', async () => {
    const offline = answer(() => { throw new Error('offline') })
    const wrapper = show(BatchFlavourView, { batch: WHEAT_BEER })
    await flushPromises()
    expect(strength(wrapper, 'banana')).toBe('Clear')
    offline.mockClear()
    show(BatchFlavourView, { batch: { ...WHEAT_BEER, fermentation_profile_id: null } })
    await flushPromises()
    expect(offline).not.toHaveBeenCalled()
  })

  it('count from the day it was packaged, at the temperature that was read last', () => {
    answer(() => null)
    const basis = (props: object) => show(BatchFlavourView, props as any).get('[data-testid="age-basis"]').text()
    expect(basis({ batch: WHEAT_BEER })).toMatch(/^Counted at 3.*C, the storage temperature of this batch/)
    expect(basis({ batch: WHEAT_BEER, storageReading: 7 })).toMatch(/^Counted at 7.*C, the latest reading/)
    const planned = show(BatchFlavourView, { batch: { ...WHEAT_BEER, status: 'planning', conditioning_start_date: null } })
    expect(planned.find('[data-testid="age-slider"]').exists()).toBe(false)
  })

  it('offer the tasting only where the page can open it', async () => {
    answer(() => null)
    expect(show(BatchFlavourView, { batch: WHEAT_BEER }).find('[data-testid="flavour-taste"]').exists()).toBe(false)
    const wrapper = show(BatchFlavourView, { batch: { ...WHEAT_BEER, taste_flavours: ['clove'] }, canTaste: true })
    const button = wrapper.get('[data-testid="flavour-taste"]')
    expect(button.text()).toBe('Edit what you tasted')
    await button.trigger('click')
    expect(wrapper.emitted('taste')).toHaveLength(1)
  })
})

describe('the Flavour view of the conditioning page', () => {
  it('is a tab, remembered, and opens the page’s tasting sheet', async () => {
    specGlobals.useState('current-user', () => null).value = { id: 1, role: 'brewer', username: 'brewer' }
    specGlobals.useState('current-user-loaded', () => false).value = true
    answer(() => null)
    const wrapper = show(FermentationTracker, { batchId: 41, phase: 'conditioning', batch: WHEAT_BEER })
    await flushPromises()
    expect(wrapper.find('[data-testid="flavour-view"]').exists()).toBe(false)
    await wrapper.get('[data-testid="view-flavour"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="flavour-view"] [data-testid="flavour-taste"]').exists()).toBe(true))
    await wrapper.get('[data-testid="flavour-taste"]').trigger('click')
    expect(wrapper.emitted('open-tasting')).toHaveLength(1)
    expect(JSON.stringify(localStorage)).toContain('flavour')
  })

  it('goes by the newest reading that has a temperature', async () => {
    specGlobals.useState('current-user', () => null).value = { id: 1, role: 'brewer', username: 'brewer' }
    specGlobals.useState('current-user-loaded', () => false).value = true
    localStorage.clear()
    const reading = (id: number, day: string, over: object) => ({ id, batch_id: 41, timestamp: `2026-12-${day}T12:00:00Z`, gravity: null, temperature: null, pressure_bar: null, source: 'manual', ...over })
    const readings = [reading(1, '15', { temperature: 12 }), reading(2, '18', { temperature: 6 }), reading(3, '20', { pressure_bar: 0.8 })]
    specGlobals.fetch = vi.fn((url: string) => Promise.resolve({ ok: true, status: 200, statusText: 'OK', json: () => Promise.resolve(url.includes('readings') ? readings : url.includes('/plan') ? null : []) }))
    const wrapper = show(FermentationTracker, { batchId: 41, phase: 'conditioning', batch: WHEAT_BEER })
    await flushPromises()
    await wrapper.get('[data-testid="view-flavour"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="age-basis"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="age-basis"]').text()).toMatch(/^Counted at 6.*C, the latest reading/)
  })
})
