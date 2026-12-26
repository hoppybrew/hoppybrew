/** The list of the three profile pages (#209). */
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import MiniProfileCurve from '@/components/profiles/MiniProfileCurve.vue'
import ProfileKindList from '@/components/profiles/ProfileKindList.vue'

const readOnly = ref(false)
vi.mock('@/composables/useCurrentUser', () => ({ useCurrentUser: () => ({ readOnly, load: vi.fn() }) }))

const slot = { template: '<div><slot /></div>' }
const stubs = {
  Icon: true,
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
  DropdownMenu: slot, DropdownMenuTrigger: slot, DropdownMenuContent: slot, DropdownMenuSeparator: true,
  DropdownMenuItem: { template: '<button type="button"><slot /></button>' },
}
const TAP = { id: 1, name: 'Tap' }
const BURTON = { id: 2, name: 'Burton' }
const groups = [{
  kind: 'crisp', title: 'Dry and crisp', result: 'The bitterness stands out.',
  rows: [
    { profile: TAP, figures: 'Sulfate 200', badges: ['Source water'], same: 'The same as “Burton”.' },
    { profile: BURTON, figures: 'Sulfate 610', locked: true },
  ],
}]
const list = (props = {}) => mount(ProfileKindList, { props: { groups, ...props } as never, global: { stubs } })

describe('ProfileKindList', () => {
  it('says what a kind does to the beer, and shows each profile with its figures', () => {
    const page = list()
    expect(page.get('h2').text()).toBe('Dry and crisp')
    expect(page.text()).toContain('The bitterness stands out.')
    const [tap, burton] = page.findAll('[data-testid="profile-row"]')
    expect(tap.text()).toContain('Sulfate 200')
    expect(tap.text()).toContain('Source water')
    expect(tap.get('[data-testid="profile-same"]').text()).toBe('The same as “Burton”.')
    expect(burton.find('[data-testid="profile-same"]').exists()).toBe(false)
  })

  it('opens from the row, edits and deletes from the menu', async () => {
    const page = list()
    for (const id of ['open', 'edit', 'delete']) await page.get(`[data-testid="profile-${id}"]`).trigger('click')
    expect([page.emitted('open'), page.emitted('edit'), page.emitted('delete')]).toEqual([[[TAP]], [[TAP]], [[TAP]]])
  })

  it('links the row to its page when it has one', () => {
    const page = list({ link: (p: { id: number }) => `/profiles/mash/${p.id}` })
    expect(page.findAll('a[data-testid="profile-open"]').map((a) => a.attributes('href'))).toEqual(['/profiles/mash/1', '/profiles/mash/2'])
  })

  it('has no menu for the app\'s own profiles, nor for who may only read', () => {
    expect(list().findAll('[data-testid="profile-menu"]')).toHaveLength(1)
    readOnly.value = true
    expect(list().findAll('[data-testid="profile-menu"]')).toHaveLength(0)
    readOnly.value = false
  })
})

describe('MiniProfileCurve', () => {
  const steps = [{ name: '', temperature: 20, hold: 5, ramp: 0 }]
  const path = (props: object) => mount(MiniProfileCurve, { props: { steps, span: 10, low: 0, high: 20, ...props } }).findAll('path')

  it('draws on the shared scales: half the time is half the width', () => {
    expect(path({})[1].attributes('d')).toBe('M3.0,3.0L80.0,3.0')
  })

  it('draws no line without steps, and nothing broken without a span', () => {
    expect(path({ steps: [] })).toHaveLength(1)
    expect(path({ span: 0, low: 20 })[1].attributes('d')).not.toContain('NaN')
  })
})
