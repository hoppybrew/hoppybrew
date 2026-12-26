/** Brew again (#184): the choice, the recipe it makes, and the form it opens. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import BrewAgainDialog from '@/components/batch/BrewAgainDialog.vue'
import NewBatchPage from '@/pages/batches/newBatch.vue'
import RecipeDetailHeading from '@/components/recipe/detail/RecipeDetailHeading.vue'

const { push, route, createBatchFromForm } = vi.hoisted(() => ({
  push: vi.fn(),
  route: { params: {}, query: {} as Record<string, string> },
  createBatchFromForm: vi.fn(async () => ({ id: 99 })),
}))
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ push }) }))
vi.mock('@/composables/useRecipes', () => ({
  useRecipes: () => ({ listRecipes: async () => [{ id: '3', name: 'House Pale', batch_size: 20 }, { id: '8', name: 'Other', batch_size: 10 }] }),
}))
vi.mock('@/composables/useBatches', () => ({
  useBatches: () => ({ createBatchFromForm, batches: { value: [] }, fetchAll: async () => undefined }),
}))

const kilos = (amount: number) => ({ amount, unit: 'kg', display: null, use: null, time: null, alpha: null })
const LOOK = {
  batch_id: 7, batch_number: 12, brew_date: '2026-03-14T00:00:00Z', batch_size: 21, brewer: 'Sam', recipe_name: 'House Pale',
  original: { id: 3, name: 'House Pale' }, original_edited_since: false,
  changes: [{ kind: 'fermentable', name: 'Pale Malt', planned: kilos(4.5), brewed: kilos(4.8) }],
  comes_along: [{ what: 'equipment', id: 2, name: '20 L kettle' }, { what: 'mash', id: 5, name: null }],
  profiles: { equipment_id: 2, mash_profile_id: 5, water_profile_id: null, yeast_calc_settings: { pitchRate: 0.75 } },
  next_batch_number: 36, recipes_made: [],
}
const BATCH = {
  id: 7, batch_name: 'House Pale', batch_number: 12, status: 'complete', taste_rating: 82, taste_notes: 'A touch too bitter.',
  as_brewed: { figures: [{ key: 'abv', label: 'ABV', unit: '%', value: 5.6, planned: 5.2, status: 'measured', note: null }] },
}

let sent: { url: string; method: string; body: any }[]
let look: unknown
let refusal: string | null
const slot = { template: '<div><slot /></div>' }
const stubs = {
  Icon: true, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, InventoryAvailabilityCheck: true,
  Dialog: slot, DialogContent: slot, DialogHeader: slot, DialogTitle: slot, DialogDescription: slot, DialogFooter: slot,
  OwnerBadge: true, OwnerReassign: true,
}
const held: VueWrapper<any>[] = []
const show = async (component: any, props: Record<string, unknown> = {}) => {
  const wrapper = mount(component, { props, global: { stubs }, attachTo: document.body })
  held.push(wrapper)
  await flushPromises()
  return wrapper
}
const dialog = () => show(BrewAgainDialog, { open: true, batch: BATCH })
const press = async (wrapper: VueWrapper<any>, id: string) => {
  await wrapper.get(`[data-testid="${id}"]`).trigger('click')
  await flushPromises()
}
const made = () => sent.filter(({ method }) => method === 'POST')

beforeEach(() => {
  sent = []
  look = LOOK
  refusal = null
  route.query = {}
  push.mockClear()
  createBatchFromForm.mockClear()
  vi.stubGlobal('useRouter', () => ({ push }))
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    sent.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null })
    if (refusal && (method === 'POST' || look === null)) return new Response(JSON.stringify({ detail: refusal }), { status: 400, headers: { 'Content-Type': 'application/json' } })
    return new Response(JSON.stringify(method === 'POST' ? { id: 44 } : look), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => {
  held.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
})

describe('the dialog', () => {
  it('shows what was changed, how it went and what comes along', async () => {
    const text = (await dialog()).text().replace(/\s+/g, ' ')
    expect(text).toContain('Brew House Pale again')
    expect(text).toContain('What you changed last time')
    expect(text).toMatch(/Pale Malt\s?4\.5 kg → ?became ?4\.8 kg/)
    expect(text).toContain('5.6 %, planned 5.2 %')
    expect(text).toContain('82 / 100')
    expect(text).toContain('A touch too bitter.')
    expect(text).toContain('20 L kettle')
    expect(text).toContain('as last time')
  })

  it('as brewed: makes a recipe, then opens the form with it', async () => {
    const wrapper = await dialog()
    expect((wrapper.get('#brew-again-name').element as HTMLInputElement).value).toBe('House Pale, batch 12')
    await wrapper.get('#brew-again-name').setValue('  Summer Pale ')
    await press(wrapper, 'brew-again-plan')
    expect(made()).toEqual([expect.objectContaining({ body: { amounts: 'brewed', name: 'Summer Pale' } })])
    expect(made()[0].url).toMatch(/\/batches\/7\/brew-again\/recipe$/)
    expect(push).toHaveBeenCalledWith({ path: '/batches/newBatch', query: { again: '7', recipe: '44' } })
    expect(wrapper.emitted('update:open')).toEqual([[false]])
  })

  it('the original: makes nothing, or a version when it is to be changed', async () => {
    const wrapper = await dialog()
    await wrapper.get('[data-testid="brew-again-original"]').setValue(true)
    expect(wrapper.find('#brew-again-name').exists()).toBe(false)
    await press(wrapper, 'brew-again-plan')
    expect(made()).toEqual([])
    expect(push).toHaveBeenLastCalledWith({ path: '/batches/newBatch', query: { again: '7', recipe: '3' } })
    await press(wrapper, 'brew-again-edit')
    expect(made()[0].body).toEqual({ amounts: 'original', name: 'House Pale, my version' })
    expect(push).toHaveBeenLastCalledWith({ path: '/recipes/44', query: { edit: '1' } })
  })

  it('asks nothing when nothing was changed', async () => {
    look = { ...LOOK, changes: [] }
    const wrapper = await dialog()
    expect(wrapper.find('[data-testid="brew-again-unchanged"]').exists()).toBe(true)
    expect(wrapper.findAll('input')).toHaveLength(0)
    await press(wrapper, 'brew-again-plan')
    expect(made()).toEqual([])
    expect(push).toHaveBeenLastCalledWith({ path: '/batches/newBatch', query: { again: '7', recipe: '3' } })
  })

  it('without the original it is the recipe as brewed', async () => {
    look = { ...LOOK, changes: [], original: null }
    const wrapper = await dialog()
    expect(wrapper.text()).toContain('The recipe is gone')
    await press(wrapper, 'brew-again-plan')
    expect(made()[0].body.amounts).toBe('brewed')
  })

  it('says when the difference may be an edit of the recipe', async () => {
    look = { ...LOOK, original_edited_since: true }
    expect((await dialog()).text()).toContain('How it differs from the recipe today')
  })

  it('stays open with the reason when the name is taken or empty', async () => {
    const wrapper = await dialog()
    refusal = 'Recipe with this name already exists'
    await press(wrapper, 'brew-again-plan')
    expect(wrapper.get('[data-testid="brew-again-problem"]').text()).toContain('already exists')
    await wrapper.get('#brew-again-name').setValue(' ')
    await press(wrapper, 'brew-again-plan')
    expect(wrapper.get('[data-testid="brew-again-problem"]').text()).toBe('Give the new recipe a name.')
    expect(push).not.toHaveBeenCalled()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('the new-batch form', () => {
  it('starts as the earlier batch, and sends its profiles', async () => {
    route.query = { again: '7', recipe: '3' }
    const wrapper = await show(NewBatchPage)
    const value = (id: string) => (wrapper.get(id).element as HTMLInputElement).value
    expect([value('#batch_name'), value('#batch_number'), value('#batch_size'), value('#brewer')]).toEqual(['House Pale', '36', '21', 'Sam'])
    expect(wrapper.get('[data-testid="new-batch-earlier"]').text()).toContain('From batch #12')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(createBatchFromForm).toHaveBeenCalledWith(expect.objectContaining({
      recipe_id: '3', batch_size: 21, equipment_id: 2, mash_profile_id: 5, water_profile_id: null, yeast_calc_settings: { pitchRate: 0.75 },
    }))
  })

  it('says so when the earlier batch cannot be read, and still has the recipe', async () => {
    route.query = { again: '7', recipe: '3' }
    look = null
    refusal = 'Batch not found'
    const wrapper = await show(NewBatchPage)
    expect(wrapper.get('[role="alert"]').text()).toContain('Batch not found')
    expect(wrapper.find('[data-testid="new-batch-earlier"]').exists()).toBe(false)
  })
})

it('a recipe says which batch it is from', async () => {
  const wrapper = await show(RecipeDetailHeading, {
    recipe: { id: 44, name: 'Summer Pale', made_from_batch: { id: 7, batch_number: 12, brew_date: '2026-03-14T00:00:00Z' } },
    isEditMode: false, isSnapshot: false, isAdmin: false, form: {}, assignOwner: async () => {}, styleId: '',
  })
  const line = wrapper.get('[data-testid="recipe-made-from-batch"]')
  expect(line.text().replace(/\s+/g, ' ')).toBe('From your batch #12, brewed 14 Mar 2026')
  expect(line.get('a').attributes('href')).toBe('/batches/7')
})
