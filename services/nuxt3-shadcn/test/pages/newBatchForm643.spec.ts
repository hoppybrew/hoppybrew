/**
 * The New Batch form uses the shared form controls (#643).
 *
 * Its fields were bare `<input>` / `<select>` elements with a `mt-1 block
 * w-full` class: no border, about 24px tall, nothing like the app's other
 * forms. They are the shared `Input`, `Select` and `Label` now.
 *
 * Only the look changes. The same six fields, each still required, and the
 * request body is the same object with the same types: the recipe id stays a
 * number, as the native `<select>` gave it, and the batch number and size stay
 * numbers, as `type="number"` gave them. (The real browser comparison of the
 * request bodies before and after is in the pull request.)
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import NewBatch from '@/pages/batches/newBatch.vue'

const route = { path: '/batches/newBatch', params: {}, query: {} as Record<string, string> }
const push = vi.fn()
const back = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push, back, replace: vi.fn() }),
  useRoute: () => route,
}))

const RECIPES = [
  { id: 7, name: 'Pale Ale' },
  { id: 9, name: 'Dry Stout' },
]
vi.mock('@/composables/useRecipes', () => ({
  useRecipes: () => ({ listRecipes: () => Promise.resolve(RECIPES) }),
}))

const createBatchFromForm = vi.fn((body: Record<string, unknown>) =>
  Promise.resolve({ id: 42, ...body })
)
vi.mock('@/composables/useBatches', () => ({
  useBatches: () => ({ createBatchFromForm, batches: { value: [{ batch_number: 33 }, { batch_number: 1 }] }, fetchAll: async () => undefined }),
}))

vi.mock('@/components/batch/InventoryAvailabilityCheck.vue', () => ({
  default: { name: 'InventoryAvailabilityCheck', template: '<div />' },
}))

enableAutoUnmount(afterEach)
afterEach(() => {
  route.query = {}
  createBatchFromForm.mockClear()
  push.mockClear()
})

const mountPage = async () => {
  const wrapper = mount(NewBatch, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

const TEXT_FIELDS = ['batch_name', 'batch_number', 'batch_size', 'brewer', 'brew_date']

describe('the New Batch form (#643)', () => {
  it('draws its text fields with the shared Input: bordered, 40px', async () => {
    const wrapper = await mountPage()
    for (const id of TEXT_FIELDS) {
      const classes = wrapper.get(`input#${id}`).classes()
      expect(classes, id).toContain('border')
      expect(classes, id).toContain('border-input')
      expect(classes, id).toContain('h-10')
      expect(classes, id).toContain('rounded-md')
    }
  })

  it('picks the recipe with the shared Select, labelled "Recipe"', async () => {
    const wrapper = await mountPage()
    const trigger = wrapper.get('#recipe')
    expect(trigger.element.tagName).toBe('BUTTON')
    expect(trigger.attributes('role')).toBe('combobox')
    expect(trigger.classes()).toContain('border-input')
    expect(trigger.text()).toBe('Select a recipe')
    expect(wrapper.get('label[for="recipe"]').text()).toBe('Recipe')
  })

  it('uses the shared Label for every field', async () => {
    const wrapper = await mountPage()
    for (const id of ['recipe', ...TEXT_FIELDS]) {
      const label = wrapper.get(`label[for="${id}"]`)
      expect(label.classes(), id).toContain('leading-none')
      expect(label.classes(), id).not.toContain('text-gray-700')
    }
  })

  it('keeps every field required, with the same input types', async () => {
    const wrapper = await mountPage()
    const types = Object.fromEntries(
      TEXT_FIELDS.map((id) => [id, wrapper.get(`input#${id}`).attributes('type')])
    )
    expect(types).toEqual({
      batch_name: 'text',
      batch_number: 'number',
      batch_size: 'number',
      brewer: 'text',
      brew_date: 'date',
    })
    for (const id of TEXT_FIELDS) {
      expect(wrapper.get(`input#${id}`).attributes(), id).toHaveProperty('required')
    }
    // The recipe is required through the Select's hidden native <select>,
    // which is what the browser validates on submit.
    const native = wrapper.get('form select[aria-hidden="true"]')
    expect(native.attributes()).toHaveProperty('required')
  })

  it('posts the same body, with numbers as numbers', async () => {
    route.query = { recipe: '9' }
    const wrapper = await mountPage()
    // The recipe it was opened for shows by name in the Select.
    expect(wrapper.get('#recipe').text()).toBe('Dry Stout')
    expect(wrapper.get<HTMLInputElement>('input#batch_name').element.value).toBe('Dry Stout')
    // The next one after #33, and not #1 again.
    expect(wrapper.get<HTMLInputElement>('input#batch_number').element.value).toBe('34')

    await wrapper.get('input#batch_number').setValue('3')
    await wrapper.get('input#batch_size').setValue('23.5')
    await wrapper.get('input#brewer').setValue('Test Brewer')
    await wrapper.get('input#brew_date').setValue('2026-12-20')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(createBatchFromForm).toHaveBeenCalledTimes(1)
    expect(createBatchFromForm.mock.calls[0][0]).toStrictEqual({
      recipe_id: 9,
      batch_name: 'Dry Stout',
      batch_number: 3,
      batch_size: 23.5,
      brewer: 'Test Brewer',
      brew_date: '2026-12-20',
    })
    expect(push).toHaveBeenCalledWith('/batches/42')
  })

  it('makes nothing until Create Batch, and Cancel goes back', async () => {
    route.query = { recipe: '9' }
    const wrapper = await mountPage()
    expect(wrapper.text()).toContain('nothing is taken from your stock yet')
    await wrapper.get('[data-testid="new-batch-cancel"]').trigger('click')
    expect(back).toHaveBeenCalledTimes(1)
    expect(createBatchFromForm).not.toHaveBeenCalled()
  })

  it('keeps a name the brewer typed when the recipe changes', async () => {
    route.query = { recipe: '9' }
    const wrapper = await mountPage()
    const name = () => wrapper.get<HTMLInputElement>('input#batch_name').element.value
    const pick = (id: string) => wrapper.get('form select[aria-hidden="true"]').setValue(id)
    await pick('7')
    expect(name()).toBe('Pale Ale')
    await wrapper.get('input#batch_name').setValue('Birthday beer')
    await pick('9')
    expect(name()).toBe('Birthday beer')
  })
})
