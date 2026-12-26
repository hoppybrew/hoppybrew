import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import BatchCard from '@/components/BatchCard.vue'
import type { Batch } from '@/composables/useBatches'
import { atBrewerTime, localDay, restoreClock } from '../utils/brewerClock'

describe('BatchCard.vue', () => {
  const mockBatch: Batch = {
    id: '1',
    recipe_id: '10',
    batch_name: 'Test Batch IPA',
    batch_size: 20,
    status: 'fermenting',
    brew_date: '2024-11-01',
    og: 1.06,
    fg: 1.012,
    abv: 6.2,
    created_at: '2024-11-01',
    updated_at: '2024-11-01',
  }

  const role = (name: string | null) => {
    useState<unknown>('current-user', () => null).value = name ? { id: 1, username: 'u', role: name } : null
    useState<boolean>('current-user-loaded', () => false).value = true
  }
  // Known from the start, so no card asks the server who it is.
  beforeEach(() => role('brewer'))

  it('renders batch information correctly', () => {
    const wrapper = mount(BatchCard, {
      props: {
        batch: mockBatch,
      },
    })

    expect(wrapper.text()).toContain('Test Batch IPA')
    expect(wrapper.text()).toContain('fermenting')
  })

  it('shows the brew date', () => {
    const wrapper = mount(BatchCard, {
      props: {
        batch: mockBatch,
      },
    })

    expect(wrapper.text()).toContain('Brew Date:')
  })

  /**
   * "Days in Stage" used to be printed for every batch, from
   * `fermentation_start_date || brew_date || created_at`. The first of those
   * columns **has never existed**, so in practice the badge was the age of the
   * beer rather than the time in the stage: the same number on a batch in
   * planning as on one in packaging, and 1,800-odd days on a batch archived in
   * 2021. #368 gave the app one definition of a phase start, and
   * this card now shows the row only when that definition has an answer.
   *
   * This batch is `fermenting`, which no column dates, and the card is given
   * no workflow history -- the batch list loads 34 batches and will not make
   * 34 extra requests for a badge. So there is nothing to show, and nothing is
   * shown.
   */
  it('hides days in stage when nothing records when the stage started', () => {
    const wrapper = mount(BatchCard, {
      props: {
        batch: mockBatch,
      },
    })

    expect(wrapper.find('[data-testid="batch-card-days"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Days in Stage:')
    // And in particular not a 0, which is what the house rule is about.
    expect(wrapper.text()).not.toContain('0 days')
  })

  it('shows days in stage for a phase that has a date column', () => {
    const wrapper = mount(BatchCard, {
      props: {
        // `conditioning` is dated by `conditioning_start_date`, so this one
        // has a real answer without any history.
        batch: {
          ...mockBatch,
          status: 'conditioning',
          // Today on the brewer's calendar, as the card counts (#604). This
          // was the UTC day, which is yesterday for the first hour after
          // local midnight in Central Europe, and the card then said "2 days".
          conditioning_start_date: localDay(),
        } as Batch,
      },
    })

    expect(wrapper.text()).toContain('Days in Stage:')
    // Day 1 is the day it went in, which is how a brewer counts.
    expect(wrapper.find('[data-testid="batch-card-days"]').text()).toBe('1 day')
  })

  describe('just after midnight, while UTC is still on the day before', () => {
    beforeEach(() => atBrewerTime())
    afterEach(restoreClock)

    const daysShown = (conditioning_start_date: string) =>
      mount(BatchCard, {
        props: {
          batch: { ...mockBatch, status: 'conditioning', conditioning_start_date } as Batch,
        },
      })
        .find('[data-testid="batch-card-days"]')
        .text()

    it('counts from the local day', () => {
      // 00:30 on the 12th in Central Europe; 23:30 on the 11th in UTC.
      expect(localDay()).toBe('2026-12-12')
      expect(new Date().toISOString().slice(0, 10)).toBe('2026-12-11')

      expect(daysShown('2026-12-12')).toBe('1 day')
      expect(daysShown('2026-12-11')).toBe('2 days')
    })
  })

  it('displays gravity readings when available', () => {
    const wrapper = mount(BatchCard, {
      props: {
        batch: mockBatch,
      },
    })

    expect(wrapper.text()).toContain('1.060') // measured OG
    expect(wrapper.text()).toContain('1.012') // measured FG
  })

  it('handles different batch statuses', () => {
    const completedBatch: Batch = { ...mockBatch, status: 'complete' }
    const wrapper = mount(BatchCard, {
      props: {
        batch: completedBatch,
      },
    })

    expect(wrapper.text()).toContain('complete')
  })

  const card = (batch: Partial<Batch> = {}) =>
    mount(BatchCard, {
      props: { batch: { ...mockBatch, ...batch } as Batch },
      global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
      attachTo: document.body,
    })
  const inMenu = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="batch-menu-${id}"]`)
  const openMenu = async (wrapper: ReturnType<typeof card>) => {
    await wrapper.get('[data-testid="batch-menu"]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
  }

  it('is one link to the batch, with no button for it', () => {
    const wrapper = card()
    const name = wrapper.get('[data-testid="batch-card-link"]')
    expect(name.text()).toBe('Test Batch IPA')
    expect(name.attributes('href')).toBe('/batches/1')
    expect(wrapper.text()).not.toContain('View Details')
    wrapper.unmount()
  })

  it('goes by its recipe when an import called it "Batch"', () => {
    const recipe = { id: 10, name: 'Corner Table Bitter', style_name: 'Best Bitter' }
    const wrapper = card({ batch_name: 'Batch', recipe } as unknown as Partial<Batch>)
    expect(wrapper.get('[data-testid="batch-card-link"]').text()).toBe('Corner Table Bitter')
    // Said once, with the style still there.
    expect(wrapper.text().split('Corner Table Bitter')).toHaveLength(2)
    expect(wrapper.text()).toContain('Best Bitter')
    wrapper.unmount()
  })

  it('keeps delete inside the three dots', async () => {
    const wrapper = card()
    expect(wrapper.findAll('button')).toHaveLength(1)
    expect(inMenu('delete')).toBeNull()

    await openMenu(wrapper)
    expect(wrapper.emitted('delete')).toBeUndefined()
    inMenu('delete')!.click()
    await flushPromises()
    expect(wrapper.emitted('delete')).toEqual([[expect.objectContaining({ id: '1' })]])
    wrapper.unmount()
  })

  it('offers "Brew again" for what was brewed, not for a plan', async () => {
    const brewed = card()
    await openMenu(brewed)
    inMenu('brew-again')!.click()
    await flushPromises()
    expect(brewed.emitted('brew-again')).toHaveLength(1)
    brewed.unmount()

    const planned = card({ status: 'planning' })
    await openMenu(planned)
    expect(inMenu('delete')).not.toBeNull()
    expect(inMenu('brew-again')).toBeNull()
    planned.unmount()
  })

  it('has no menu for a viewer, who can still open the batch', () => {
    role('viewer')
    const wrapper = card()
    expect(wrapper.find('[data-testid="batch-menu"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="batch-card-link"]').attributes('href')).toBe('/batches/1')
    wrapper.unmount()
  })
})
