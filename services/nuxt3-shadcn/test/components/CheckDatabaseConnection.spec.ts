import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CheckDatabaseConnection from '@/components/checkDatabaseConnection.vue'
import { __resetApiNotice, useApiNotice } from '@/composables/useApiNotice'
import { specGlobals } from '../utils/specGlobals'

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('CheckDatabaseConnection.vue', () => {
  let poll: () => Promise<void> = async () => {}

  beforeEach(() => {
    __resetApiNotice()
    vi.spyOn(globalThis, 'setInterval').mockImplementation(((run: () => Promise<void>) => {
      poll = run
      return 0
    }) as never)
    vi.spyOn(globalThis, 'clearInterval').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    __resetApiNotice()
    vi.restoreAllMocks()
  })

  it('shows nothing before the first answer and while the server answers', async () => {
    specGlobals.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    const wrapper = mount(CheckDatabaseConnection)
    expect(wrapper.text()).toBe('')
    await flushPromises()
    expect(specGlobals.fetch).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toBe('')
    expect(wrapper.find('[data-testid="connection-lost"]').exists()).toBe(false)
  })

  it('says Disconnected when /health fails, and is quiet again once it answers', async () => {
    specGlobals.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 })
    const wrapper = mount(CheckDatabaseConnection)
    await flushPromises()
    expect(wrapper.text()).toContain('Disconnected')

    specGlobals.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    await poll()
    await flushPromises()
    expect(wrapper.text()).toBe('')
  })

  it('leaves it to the notice at the top of the page when that one is up', async () => {
    specGlobals.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 })
    useApiNotice().state.value = 'unreachable'
    const wrapper = mount(CheckDatabaseConnection)
    await flushPromises()
    expect(wrapper.text()).toBe('')
  })
})
