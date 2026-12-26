/**
 * Whose preferences are loaded, and a save the server does not take (#660).
 *
 * 1. One browser copy served every account, so a writer who signed in after
 *    a viewer started from the viewer's units, and their next change sent
 *    them to the server for everybody.
 * 2. The "already loaded" flag lived for the whole page load, so signing out
 *    and in as someone else kept the previous person's preferences.
 * 3. A writer's failed save was only logged: the screen kept the new value
 *    and the server's came back on the next load.
 *
 * The composable's own wiring sits behind `import.meta.client`, which vitest
 * resolves to false (see useAuthSession.spec.ts), so these drive the
 * functions it calls, with the same shared state.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { ref } from 'vue'
import {
  cachedPreferencesFor,
  mergedPreferences,
  onIdentityChange,
  resetPreferencesState,
  savePreferencesFor,
  syncPreferences,
  type PreferencesState,
  type UserPreferences,
} from '@/composables/useUserPreferences'
import type { ToastApi } from '@/composables/useToast'

const URL = '/api/settings'
const VIEWER = { id: 2, role: 'viewer' as const }
const BREWER = { id: 1, role: 'brewer' as const }
const OTHER_BREWER = { id: 3, role: 'brewer' as const }

const DEFAULTS = mergedPreferences({}, {})

type Answer = { status: number; body?: unknown } | Error

let state: PreferencesState
let calls: { method: string; body: unknown }[]
// What the next GET / PUT answers; a function lets a test hold the answer back.
let getAnswer: () => Promise<Answer> | Answer
let putAnswer: () => Promise<Answer> | Answer
let toast: { error: Mock<ToastApi['error']> }

const respond = (answer: Answer) => {
  if (answer instanceof Error) throw answer
  const ok = answer.status < 400
  return {
    ok,
    status: answer.status,
    statusText: ok ? 'OK' : 'Refused',
    json: async () => answer.body ?? {},
    text: async () => JSON.stringify(answer.body ?? {}),
    headers: new Headers({ 'content-type': 'application/json' }),
  } as unknown as Response
}

const save = (
  current: { id: number; role: 'viewer' | 'brewer' } | null,
  change: Partial<UserPreferences>
) => {
  state.preferences.value = { ...state.preferences.value, ...change }
  return savePreferencesFor(state, { ...state.preferences.value }, current, {
    url: URL,
    toast,
  })
}

const signOut = () => onIdentityChange(state, null, false, () => {})

const puts = () => calls.filter((c) => c.method === 'PUT')
const gets = () => calls.filter((c) => c.method === 'GET')

beforeEach(() => {
  localStorage.clear()
  state = { preferences: ref({ ...DEFAULTS }), install: ref({}) }
  resetPreferencesState(state)
  calls = []
  getAnswer = () => ({ status: 200, body: {} })
  putAnswer = () => ({ status: 200, body: {} })
  toast = { error: vi.fn<ToastApi['error']>() }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return respond(await (method === 'PUT' ? putAnswer() : getAnswer()))
    })
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("one account's units never reach another (#660 item 1)", () => {
  it('starts a writer after a viewer on this browser from the install, and sends none of the viewer\'s units', async () => {
    await syncPreferences(state, VIEWER, URL)
    await save(VIEWER, { gravityUnit: 'plato', volumeUnit: 'gallons' })
    expect(puts()).toEqual([])

    signOut()
    await syncPreferences(state, BREWER, URL)
    expect(state.preferences.value).toEqual(DEFAULTS)

    await save(BREWER, { currency: 'NOK' })
    expect(puts()).toHaveLength(1)
    expect(puts()[0].body).toEqual({ ...DEFAULTS, currency: 'NOK' })
  })

  it('gives a viewer their own units back when they sign in again', async () => {
    await syncPreferences(state, VIEWER, URL)
    await save(VIEWER, { gravityUnit: 'plato' })
    signOut()
    await syncPreferences(state, BREWER, URL)
    signOut()

    await syncPreferences(state, VIEWER, URL)
    expect(state.preferences.value.gravityUnit).toBe('plato')
  })

  it("does not start one writer from another writer's copy either", async () => {
    await syncPreferences(state, BREWER, URL)
    await save(BREWER, { colorUnit: 'srm' })
    signOut()

    getAnswer = () => new TypeError('Failed to fetch')
    await syncPreferences(state, OTHER_BREWER, URL)
    expect(state.preferences.value).toEqual(DEFAULTS)
  })

  it("keeps a writer's own copy when the server cannot be reached", async () => {
    await syncPreferences(state, BREWER, URL)
    await save(BREWER, { colorUnit: 'srm' })
    signOut()

    getAnswer = () => new TypeError('Failed to fetch')
    await syncPreferences(state, BREWER, URL)
    expect(state.preferences.value.colorUnit).toBe('srm')
  })

  it('ignores and removes the copies kept before #660, which say nobody\'s name', async () => {
    localStorage.setItem('hoppybrew-user-preferences', JSON.stringify({ gravityUnit: 'plato' }))
    localStorage.setItem('hoppybrew-user-preferences-own', JSON.stringify({ currency: 'GBP' }))

    await syncPreferences(state, BREWER, URL)
    expect(state.preferences.value).toEqual(DEFAULTS)
    expect(localStorage.getItem('hoppybrew-user-preferences')).toBeNull()
    expect(localStorage.getItem('hoppybrew-user-preferences-own')).toBeNull()
  })

  it('keeps and sends nothing for an account whose preferences are not loaded', async () => {
    await syncPreferences(state, VIEWER, URL)
    state.preferences.value.gravityUnit = 'plato'

    expect(await save(BREWER, { currency: 'NOK' })).toBeNull()
    expect(puts()).toEqual([])
    expect(cachedPreferencesFor(BREWER.id)).toEqual({})
  })
})

describe('signing out or in as someone else reloads the preferences (#660 item 2)', () => {
  it('drops the loaded preferences on sign-out', async () => {
    getAnswer = () => ({ status: 200, body: { currency: 'DKK' } })
    await syncPreferences(state, BREWER, URL)
    expect(state.preferences.value.currency).toBe('DKK')

    const reload = vi.fn()
    onIdentityChange(state, null, false, reload)
    expect(state.preferences.value).toEqual(DEFAULTS)
    expect(state.install.value).toEqual({})
    expect(reload).not.toHaveBeenCalled()
  })

  it('loads them again for the next account, from the server', async () => {
    await syncPreferences(state, BREWER, URL)
    signOut()
    getAnswer = () => ({ status: 200, body: { currency: 'DKK' } })
    await syncPreferences(state, VIEWER, URL)

    expect(gets()).toHaveLength(2)
    expect(state.preferences.value.currency).toBe('DKK')
  })

  it('reloads when another account appears without a sign-out, and not for the same one', async () => {
    await syncPreferences(state, BREWER, URL)
    const reload = vi.fn()

    onIdentityChange(state, BREWER, true, reload)
    expect(reload).not.toHaveBeenCalled()
    await syncPreferences(state, BREWER, URL)
    expect(gets()).toHaveLength(1)

    onIdentityChange(state, VIEWER, true, reload)
    expect(reload).toHaveBeenCalledTimes(1)
    state.preferences.value.currency = 'GBP'
    await syncPreferences(state, VIEWER, URL)
    expect(gets()).toHaveLength(2)
    expect(state.preferences.value.currency).toBe('EUR')
  })

  it('does not apply an answer that arrives after the sign-out', async () => {
    let answer!: (a: Answer) => void
    getAnswer = () => new Promise<Answer>((resolve) => { answer = resolve })
    const loading = syncPreferences(state, BREWER, URL)
    await vi.waitFor(() => expect(answer).toBeDefined())

    signOut()
    answer({ status: 200, body: { currency: 'DKK' } })
    await loading
    expect(state.preferences.value).toEqual(DEFAULTS)
  })
})

describe("a writer's failed save is shown and undone (#660 item 3)", () => {
  beforeEach(async () => {
    getAnswer = () => ({ status: 200, body: { currency: 'DKK' } })
    await syncPreferences(state, BREWER, URL)
  })

  it("shows the server's reason and goes back to the server's value", async () => {
    putAnswer = () => ({ status: 403, body: { detail: 'Insufficient permissions' } })
    const result = await save(BREWER, { currency: 'NOK' })

    expect(result).toEqual({ where: 'failed', message: 'Insufficient permissions' })
    expect(state.preferences.value.currency).toBe('DKK')
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(toast.error.mock.calls[0][0]).toContain('Insufficient permissions')
    expect(toast.error.mock.calls[0][1]).toEqual({ title: 'Preferences not saved' })
    expect(cachedPreferencesFor(BREWER.id).currency).toBe('DKK')
  })

  it('undoes a change that never reached the server the same way', async () => {
    putAnswer = () => new TypeError('Failed to fetch')
    await save(BREWER, { volumeUnit: 'gallons' })

    expect(state.preferences.value.volumeUnit).toBe('liters')
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('goes back to the last value the server took, not the first one', async () => {
    await save(BREWER, { currency: 'NOK' })
    expect(state.install.value.currency).toBe('NOK')
    expect(toast.error).not.toHaveBeenCalled()

    putAnswer = () => ({ status: 500, body: {} })
    await save(BREWER, { currency: 'GBP' })
    expect(state.preferences.value.currency).toBe('NOK')
  })

  it('does not undo a newer change when an older save fails', async () => {
    let refuseFirst!: (a: Answer) => void
    putAnswer = () => new Promise<Answer>((resolve) => { refuseFirst = resolve })
    const first = save(BREWER, { currency: 'NOK' })
    await vi.waitFor(() => expect(refuseFirst).toBeDefined())

    putAnswer = () => ({ status: 200, body: {} })
    const newer = save(BREWER, { gravityUnit: 'plato' })
    refuseFirst({ status: 500, body: {} })
    await Promise.all([first, newer])

    expect(state.preferences.value).toMatchObject({ currency: 'NOK', gravityUnit: 'plato' })
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it("never toasts for a viewer, whose change stays in this browser", async () => {
    signOut()
    await syncPreferences(state, VIEWER, URL)
    putAnswer = () => ({ status: 403, body: {} })
    await save(VIEWER, { currency: 'NOK' })

    expect(puts()).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
    expect(state.preferences.value.currency).toBe('NOK')
  })
})

/** An answer the test gives when it wants to. */
const held = () => {
  let give!: (answer: Answer) => void
  const answer = new Promise<Answer>((resolve) => (give = resolve))
  return { answer, give }
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('saves and loads that overlap', () => {
  it('sends one save at a time, so the last choice is the one that stays (#186)', async () => {
    await syncPreferences(state, BREWER, URL)
    const first = held()
    putAnswer = () => first.answer
    const older = save(BREWER, { currency: 'SEK' })
    const newer = save(BREWER, { currency: 'NOK' })
    await settled()
    expect(puts()).toHaveLength(1)

    putAnswer = () => ({ status: 200, body: {} })
    first.give({ status: 200, body: {} })
    await Promise.all([older, newer])
    expect(puts().map((c) => (c.body as UserPreferences).currency)).toEqual(['SEK', 'NOK'])
    expect(cachedPreferencesFor(1).currency).toBe('NOK')
    expect(state.install.value.currency).toBe('NOK')
  })

  it('goes back to the save before it when the last one is refused', async () => {
    await syncPreferences(state, BREWER, URL)
    const answers: Answer[] = [{ status: 200, body: {} }, { status: 500, body: { detail: 'No' } }]
    putAnswer = () => answers.shift()!
    await Promise.all([save(BREWER, { currency: 'SEK' }), save(BREWER, { currency: 'NOK' })])
    expect(state.preferences.value.currency).toBe('SEK')
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('does not send a waiting save once the account has signed out', async () => {
    await syncPreferences(state, BREWER, URL)
    const first = held()
    putAnswer = () => first.answer
    const older = save(BREWER, { currency: 'SEK' })
    const newer = save(BREWER, { currency: 'NOK' })
    await settled()
    signOut()
    first.give({ status: 200, body: {} })
    await older
    expect(await newer).toBeNull()
    expect(puts()).toHaveLength(1)
    expect(state.preferences.value).toEqual(DEFAULTS)
  })

  it('keeps a change made while the settings load, and the rest of the install (#187)', async () => {
    const load = held()
    getAnswer = () => load.answer
    const loading = syncPreferences(state, BREWER, URL)
    const saving = save(BREWER, { currency: 'NOK' })
    await settled()
    expect(state.preferences.value.currency).toBe('NOK')

    load.give({ status: 200, body: { currency: 'SEK', gravityUnit: 'plato' } })
    await Promise.all([loading, saving])
    expect(state.preferences.value).toMatchObject({ currency: 'NOK', gravityUnit: 'plato' })
    expect(cachedPreferencesFor(1)).toMatchObject({ currency: 'NOK', gravityUnit: 'plato' })
    // Not this browser's defaults over what the install had.
    expect(puts().map((c) => c.body)).toEqual([
      { ...DEFAULTS, currency: 'NOK', gravityUnit: 'plato' },
    ])
  })
})
