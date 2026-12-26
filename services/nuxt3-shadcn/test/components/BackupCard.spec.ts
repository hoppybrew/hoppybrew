/** Settings, Backup: one file down, one file back, and nothing by surprise. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import BackupCard from '@/components/settings/BackupCard.vue'
import { PIECE, type BackupContents, type BackupStatus } from '@/composables/useBackup'
import { reply, serve, type Routes } from '../utils/aiChatApi'

const MB = 1024 ** 2
const status = (more: Partial<BackupStatus> = {}): BackupStatus => ({
  supported: true, last_backup_at: null, size: 14 * MB, product_pictures_size: 133 * MB, undo: null, ...more,
})
const inside = (more: Partial<BackupContents> = {}): BackupContents => ({
  created_at: '2026-12-01T10:00:00+00:00', app_version: '2.18.0', product_pictures: true,
  contents: { recipes: 12, batches: 3, readings: 1200, orders: 4, tastings: 2 },
  now: { recipes: 14, batches: 4, readings: 1300, orders: 4, tastings: 2 },
  admins: ['anna'], you_stay: true, ...more,
})
const UPLOAD = 'POST /backup/uploads'
const LOOK = 'GET /backup/uploads/u1'
const RESTORE = 'POST /backup/uploads/u1/restore'

const reload = vi.fn()
const assign = vi.fn()
let mounted: ReturnType<typeof mount> | undefined

async function card(now = status(), routes: Routes = {}) {
  const api = serve({
    'GET /backup': () => reply(now),
    [UPLOAD]: () => reply({ id: 'u1', received: 0 }),
    'PUT /backup/uploads/u1?offset=0': (init) => reply({ id: 'u1', received: (init?.body as Blob).size }),
    [LOOK]: () => reply(inside()),
    'DELETE /backup/uploads/u1': () => reply(null, 204),
    ...routes,
  })
  const w = (mounted = mount(BackupCard, { attachTo: document.body }))
  await flushPromises()
  // The dialogs are drawn at the end of the page, outside the card.
  const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const text = (id: string) => find(id)?.textContent?.replace(/\s+/g, ' ').trim()
  const press = async (id: string) => {
    find(id)!.click()
    await flushPromises()
  }
  const choose = async (file: Blob = new Blob(['zip'])) => {
    const input = w.get('[data-testid="backup-file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
  }
  return { api, w, find, text, press, choose }
}

beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, reload, assign })
})
afterEach(() => {
  mounted?.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  reload.mockReset()
  assign.mockReset()
})

describe('the link to the card', () => {
  it('opens the settings at it, though it comes later than the page', async () => {
    const scroll = vi.fn()
    HTMLElement.prototype.scrollIntoView = scroll
    await card()
    expect(scroll).not.toHaveBeenCalled()
    mounted?.unmount()
    vi.stubGlobal('location', { ...window.location, hash: '#backup' })
    await card()
    expect(scroll).toHaveBeenCalledOnce()
  })
})

describe('making a backup', () => {
  it('says what the file weighs with and without the shop pictures', async () => {
    const { text } = await card()
    expect(text('backup-size')).toBe('With them about 147 MB, without them about 14 MB')
    expect(text('backup-last')).toBe('You have not downloaded a backup yet.')
  })

  it('has the browser download the file it made', async () => {
    const { api, press, text, w } = await card(status(), { 'POST /backup': () => reply({ id: 'b1' }) })
    let address = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      address = this.href
    })
    await w.get('[data-testid="backup-pictures"]').setValue(false)
    await press('backup-download')
    expect(api.bodies('POST /backup')).toEqual([{ product_pictures: false }])
    expect(address).toMatch(/\/backup\/files\/b1$/)
    expect(text('backup-message')).toBe('Your browser is saving the backup.')
    expect(text('backup-last')).toMatch(/^Last backup: /)
  })

  it('tells how long ago the last one was', async () => {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000 - 1000).toISOString()
    expect((await card(status({ last_backup_at: ago(1) }))).text('backup-last')).toContain('(1 day ago)')
    mounted?.unmount()
    expect((await card(status({ last_backup_at: ago(40) }))).text('backup-last')).toContain('(40 days ago)')
  })

  it('passes on why it could not', async () => {
    const { press, text } = await card(status(), {
      'POST /backup': () => reply({ detail: 'There is not enough free space on the server.' }, 507),
    })
    await press('backup-download')
    expect(text('backup-error')).toBe('There is not enough free space on the server.')
  })

  it('has nothing to offer on SQLite but the way to do it by hand', async () => {
    const { text, find } = await card(status({ supported: false }))
    expect(text('backup-unsupported')).toContain('SQLite')
    expect(find('backup-download')).toBeNull()
  })
})

describe('restoring a backup', () => {
  it('shows the file beside today, and changes nothing before a yes', async () => {
    const { api, choose, find, text, press } = await card()
    await choose()
    expect(text('restore-counts')).toContain('Batches34')
    expect(text('restore-counts')).toContain('Readings1,2001,300')
    expect(find('restore-sign-in')).toBeNull()
    expect(find('restore-confirm')!.hasAttribute('disabled')).toBe(true)
    await press('restore-confirm')
    expect(api.calls()).not.toContain(RESTORE)
  })

  it('checks the file again after a full disk, without sending it again (#170)', async () => {
    let full = true
    const { api, choose, find, text, press } = await card(status(), {
      [LOOK]: () => full
        ? reply({ detail: 'There is not enough free space on the server.' }, 507)
        : reply(inside()),
    })
    await choose()
    expect(text('backup-error')).toBe('There is not enough free space on the server.')
    full = false
    await press('backup-look-again')
    expect(text('restore-counts')).toContain('Batches34')
    expect(find('backup-look-again')).toBeNull()
    expect(api.bodies(UPLOAD)).toHaveLength(1)
  })

  it('does not offer that for a file that was refused', async () => {
    const { choose, find } = await card(status(), { [LOOK]: () => reply({ detail: 'Damaged.' }, 422) })
    await choose()
    expect(find('backup-look-again')).toBeNull()
  })

  it('restores after the tick, and starts the app again', async () => {
    const { api, choose, press } = await card(status(), { [RESTORE]: () => reply({ you_stay: true }) })
    await choose()
    await press('restore-sure')
    await press('restore-confirm')
    expect(api.calls()).toContain(RESTORE)
    expect(reload).toHaveBeenCalledOnce()
    expect(assign).not.toHaveBeenCalled()
  })

  it('says beforehand that you will have to sign in as somebody else', async () => {
    const { choose, press, text } = await card(status(), {
      [LOOK]: () => reply(inside({ you_stay: false, product_pictures: false })),
      [RESTORE]: () => reply({ you_stay: false }),
    })
    await choose()
    expect(text('restore-sign-in')).toContain('Sign in afterwards as anna')
    expect(text('restore-no-pictures')).toContain('The ones you have stay.')
    await press('restore-sure')
    await press('restore-confirm')
    expect(assign).toHaveBeenCalledWith('/login')
  })

  it('stays open with the reason when the restore was refused', async () => {
    const { choose, press, text } = await card(status(), {
      [RESTORE]: () => reply({ detail: 'The backup could not be restored. Nothing was changed.' }, 500),
    })
    await choose()
    await press('restore-sure')
    await press('restore-confirm')
    expect(text('restore-error')).toBe('The backup could not be restored. Nothing was changed.')
    expect(reload).not.toHaveBeenCalled()
  })

  it('refuses a file that is no backup, without a dialog', async () => {
    const { choose, find, text } = await card(status(), {
      [LOOK]: () => reply({ detail: 'This is not a HoppyBrew backup. Nothing was changed.' }, 422),
    })
    await choose()
    expect(text('backup-error')).toBe('This is not a HoppyBrew backup. Nothing was changed.')
    expect(find('restore-counts')).toBeNull()
  })

  it('has the server drop the file on Cancel', async () => {
    const { api, choose, find } = await card()
    await choose()
    const cancel = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Cancel')
    cancel!.click()
    await flushPromises()
    expect(find('restore-counts')).toBeNull()
    expect(api.calls()).toContain('DELETE /backup/uploads/u1')
  })
})

describe('sending the file', () => {
  const big = new Blob([new Uint8Array(PIECE + 10)])

  it('goes in pieces', async () => {
    const { api, choose, find } = await card(status(), {
      [`PUT /backup/uploads/u1?offset=${PIECE}`]: () => reply({ id: 'u1', received: PIECE + 10 }),
    })
    await choose(big)
    expect(api.bodies(UPLOAD)).toEqual([{ size: PIECE + 10 }])
    expect(api.calls().filter((call) => call.startsWith('PUT'))).toHaveLength(2)
    expect(find('restore-counts')).not.toBeNull()
  })

  it('sends a piece again when the connection dropped', async () => {
    vi.useFakeTimers()
    let times = 0
    const { choose, find } = await card(status(), {
      'PUT /backup/uploads/u1?offset=0': () => {
        if (++times < 3) throw new TypeError('network error')
        return reply({ id: 'u1', received: 3 })
      },
    })
    await choose()
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()
    expect(times).toBe(3)
    expect(find('restore-counts')).not.toBeNull()
  })

  it('takes a refusal at its word', async () => {
    let times = 0
    const { choose, text } = await card(status(), {
      'PUT /backup/uploads/u1?offset=0': () => {
        times++
        return reply({ detail: 'The uploaded file is gone. Choose it again.' }, 404)
      },
    })
    await choose()
    expect(times).toBe(1)
    expect(text('backup-error')).toBe('The uploaded file is gone. Choose it again.')
  })
})

describe('undoing a restore', () => {
  const restored = status({ undo: { backup_from: '2026-12-01T10:00:00+00:00', until: '2027-01-01T10:00:00+00:00' } })

  it('is not offered without one', async () => {
    expect((await card()).find('backup-undo')).toBeNull()
  })

  it('asks first, then starts the app again', async () => {
    const { api, press } = await card(restored, { 'POST /backup/undo': () => reply({ you_stay: true }) })
    await press('backup-undo-open')
    expect(api.calls()).not.toContain('POST /backup/undo')
    await press('backup-undo-confirm')
    expect(api.calls()).toContain('POST /backup/undo')
    expect(reload).toHaveBeenCalledOnce()
  })
})
