/** The first page of a new install: a name and a password, or a backup. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import Welcome from '@/pages/welcome.vue'
import { LANGUAGE_KEY } from '@/lib/translate'
import { reply, serve, type Routes } from '../utils/aiChatApi'
import { specGlobals } from '../utils/specGlobals'

// Read by the page as it is imported.
vi.hoisted(() => Object.assign(globalThis, { definePageMeta: () => {} }))

const reload = vi.fn()
const assign = vi.fn()
const goTo = vi.fn()
let mounted: ReturnType<typeof mount> | undefined
let before: unknown

const anna = { id: 1, username: 'Anna', role: 'admin' }

async function page(routes: Routes = {}, code = false) {
  const sent: Record<string, unknown> = {}
  const keep = (name: string, answer: () => Response) => (init?: RequestInit) => {
    sent[name] = JSON.parse(String(init?.body))
    return answer()
  }
  const api = serve({
    'GET /setup': () => reply({ open: true, code }),
    'POST /setup/account': keep('account', () => reply(anna, 201)),
    'POST /setup/restore': keep('restore', () => reply(null, 204)),
    'GET /auth/me': () => reply(anna),
    'POST /backup/uploads': () => reply({ id: 'u1', received: 0 }),
    'PUT /backup/uploads/u1?offset=0': (init) => reply({ id: 'u1', received: (init?.body as Blob).size }),
    'GET /backup/uploads/u1': () => reply({
      created_at: '2026-12-01T10:00:00+00:00', app_version: '2.18.0', product_pictures: true,
      contents: { recipes: 12, batches: 3, readings: 1200, orders: 4, tastings: 2 },
      now: {}, admins: ['boris'], you_stay: false,
    }),
    'DELETE /backup/uploads/u1': () => reply(null, 204),
    'POST /backup/uploads/u1/restore': () => reply({ you_stay: false }),
    ...routes,
  })
  const w = (mounted = mount(Welcome, { attachTo: document.body, global: { stubs: { Icon: true } } }))
  await flushPromises()
  const fill = async () => {
    await w.get('#username').setValue('Anna')
    await w.get('#password').setValue('long enough')
  }
  const submit = async () => {
    await w.get('form').trigger('submit')
    await flushPromises()
  }
  const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  return { api, w, sent, fill, submit, find }
}

beforeEach(() => {
  before = specGlobals.navigateTo
  specGlobals.navigateTo = goTo as never
  localStorage.clear()
  vi.stubGlobal('location', { ...window.location, reload, assign })
})
afterEach(() => {
  mounted?.unmount()
  specGlobals.navigateTo = before as never
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const mock of [reload, assign, goTo]) mock.mockReset()
})

describe('the first account', () => {
  it('is made from a name and a password, and goes to the app', async () => {
    const { w, sent, fill, submit } = await page()
    expect(w.text()).toContain('Welcome to HoppyBrew')
    expect(w.find('#code').exists()).toBe(false)
    await fill()
    await submit()
    expect(sent.account).toEqual({ username: 'Anna', password: 'long enough', demo: false, code: null })
    expect(goTo).toHaveBeenCalledWith('/')
  })

  it('comes with the made-up brewery for somebody who looks around first', async () => {
    const { w, sent, fill, submit } = await page()
    await w.get('[data-testid="welcome-look"]').trigger('click')
    expect(w.text()).toContain('Look around first')
    await fill()
    await submit()
    expect(sent.account).toMatchObject({ demo: true })
  })

  it('asks for the code where one is needed', async () => {
    const { w, sent, fill, submit } = await page({}, true)
    expect(w.text()).toContain('docker compose logs app')
    await w.get('#code').setValue('abcd efgh jklm')
    await fill()
    await submit()
    expect(sent.account).toMatchObject({ code: 'abcd efgh jklm' })
  })

  it('shows the code box when the hour ended meanwhile', async () => {
    let late = false
    const { w, fill, submit } = await page({
      'GET /setup': () => reply({ open: true, code: late }),
      'POST /setup/account': () => {
        late = true
        return reply({ detail: 'HoppyBrew needs the code from the computer it runs on.' }, 403)
      },
    })
    await fill()
    await submit()
    expect(w.get('[data-testid="welcome-error"]').text()).toContain('needs the code')
    expect(w.find('#code').exists()).toBe(true)
    expect(goTo).not.toHaveBeenCalled()
  })

  it('says so when the browser keeps no session', async () => {
    const { w, fill, submit } = await page({ 'GET /auth/me': () => reply({}, 401) })
    await fill()
    await submit()
    expect(w.get('[data-testid="welcome-error"]').text()).toContain('did not keep the session')
  })

  it('can show what was typed', async () => {
    const { w } = await page()
    await w.get('button[aria-label="Show the password"]').trigger('click')
    expect(w.get('#password').attributes('type')).toBe('text')
  })
})

describe('a backup from another computer', () => {
  const choose = async (w: Awaited<ReturnType<typeof page>>['w']) => {
    await w.get('[data-testid="welcome-restore"]').trigger('click')
    const input = w.get('[data-testid="welcome-file"]')
    Object.defineProperty(input.element, 'files', { value: [new Blob(['zip'])], configurable: true })
    await input.trigger('change')
    await flushPromises()
  }

  it('is looked into, restored, and signed in to with its own account', async () => {
    const { w, sent, find } = await page()
    await choose(w)
    expect(sent.restore).toEqual({ code: null })
    expect(find('restore-counts')!.textContent).toContain('12')
    expect(find('restore-sign-in')!.textContent).toContain('boris')
    // Nothing is here yet that could be lost.
    expect(find('restore-warning')).toBeNull()
    expect(find('restore-sure')).toBeNull()
    find('restore-confirm')!.click()
    await flushPromises()
    expect(assign).toHaveBeenCalledWith('/login')
  })

  it('says why a file is refused', async () => {
    const { w } = await page({
      'GET /backup/uploads/u1': () => reply({ detail: 'This is not a HoppyBrew backup.' }, 422),
    })
    await choose(w)
    expect(w.get('[data-testid="welcome-error"]').text()).toBe('This is not a HoppyBrew backup.')
  })
})

describe('the language', () => {
  const speaks = (language: string) => vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)

  it('is the browser’s own, once', async () => {
    speaks('sk-SK')
    await page()
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('sk')
    expect(reload).toHaveBeenCalledOnce()
  })

  it.each([['cs-CZ', 'en'], ['de-DE', null], ['en-GB', null]])('stays for %s with %s chosen', async (language, chosen) => {
    speaks(language)
    if (chosen) localStorage.setItem(LANGUAGE_KEY, chosen)
    await page()
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe(chosen)
    expect(reload).not.toHaveBeenCalled()
  })
})
