import { describe, expect, it } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import BatchTaskEditDialog from '@/components/batch/BatchTaskEditDialog.vue'

const TASK = { id: 2, batch_id: 7, title: 'Clean the kegs', sort_order: 0, notes: 'All three' } as never
const text = () => document.body.textContent ?? ''
const titleBox = () => document.querySelector<HTMLInputElement>('#task-title')!
const saveButton = () =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Save')!

async function type(value: string) {
  titleBox().value = value
  titleBox().dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}

describe('BatchTaskEditDialog (#176)', () => {
  it('leaves closing to the page, and keeps what was typed when the save is refused', async () => {
    const wrapper = mount(BatchTaskEditDialog, {
      props: { open: true, task: TASK, tasks: [] },
      attachTo: document.body,
    })
    await flushPromises()
    await type('Clean four kegs')
    saveButton().click()
    await flushPromises()
    expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({ title: 'Clean four kegs', notes: 'All three' })
    expect(wrapper.emitted('update:open')).toBeUndefined()

    await wrapper.setProps({ saving: true })
    expect(saveButton().disabled).toBe(true)
    await wrapper.setProps({ saving: false, failed: true })
    expect(text()).toContain('The task was not saved.')
    expect(titleBox().value).toBe('Clean four kegs')
    expect(saveButton().disabled).toBe(false)
    wrapper.unmount()
  })

  it('opened again after Cancel, it shows the task and not what was typed', async () => {
    const wrapper = mount(BatchTaskEditDialog, {
      props: { open: true, task: TASK, tasks: [] },
      attachTo: document.body,
    })
    await flushPromises()
    await type('Something else')
    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(titleBox().value).toBe('Clean the kegs')
    wrapper.unmount()
  })
})
