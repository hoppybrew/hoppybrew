/**
 * What sets one profile apart from the next (#209): read from the temperatures
 * and times, never from the names.
 */
import { describe, expect, it } from 'vitest'
import { fermentationList, mashList, waterList } from '@/composables/profileLists'
import type { FermentationProfile } from '@/composables/useFermentationProfiles'
import type { WaterProfileRow } from '@/composables/waterProfilePage'
import {
  curveLength, fermentationCurve, fermentationKind, groupByKind, mashCurve, mashExtras, mashKind, sameCurves, temperatureTrail,
} from '@/lib/profileKinds'
import { waterCharacter } from '@/lib/waterCharacter'

const step = (temperature: number | string | null, duration_days: number, more = {}) => ({ temperature, duration_days, ...more })
const rest = (step_temp: number, step_time: number, more = {}) => ({ step_temp, step_time, ...more })

describe('fermentation', () => {
  it.each([
    ['one temperature', [step(19, 14)], 'steady'],
    ['a warm end', [step(19, 7), step(21, 3)], 'warm'],
    ['a warm end, then cold', [step(19, 7), step(21, 3), step(2, 3)], 'warm'],
    ['cold at the end', [step(19, 10), step(2, 3)], 'crash'],
    ['warm bottles after the cold', [step(19, 10), step(2, 3), step(21, 14)], 'crash'],
    ['lager', [step(12, 10), step(18, 3), step(1, 28)], 'lager'],
    ['kveik', [step(35, 4)], 'hot'],
    ['bottles at 26 °C', [step(19, 10), step(26, 14, { step_type: 'conditioning' })], 'warm'],
    ['decimals as text', [step('19.0', 10), step('2.0', 3)], 'crash'],
    ['a step without time', [step(19, 0)], 'empty'],
    ['a step without temperature', [step(null, 5)], 'empty'],
    ['nothing', [], 'empty'],
  ])('%s', (_, steps, kind) => expect(fermentationKind(steps)).toBe(kind))

  it('goes by the pressure, but a cold lager stays a lager', () => {
    expect(fermentationKind([step(20, 7)], true)).toBe('pressure')
    expect(fermentationKind([step(12, 7)], true)).toBe('lager')
  })

  it('counts the days with the ramps between the steps', () => {
    const curve = fermentationCurve([step(19, 7, { ramp_days: 1 }), step(3, 2, { ramp_days: 1 })])
    expect(curveLength(curve)).toBe(10)
    expect(temperatureTrail(curve)).toBe('19 → 3 °C')
  })

  it('writes a row: temperatures, days, pressure, and what it is like', () => {
    const profile = (id: number, name: string, over: object) =>
      ({ id, name, is_pressurized: false, is_template: false, steps: [], ...over }) as unknown as FermentationProfile
    const { groups } = fermentationList([
      profile(1, 'A', { steps: [step(19, 10)] }),
      profile(2, 'B', { steps: [step(20, 11)] }),
      profile(3, 'C', { steps: [step(19, 10)] }),
      profile(4, 'D', { steps: [step(20, 7, { pressure_psi: 12 })], is_pressurized: true }),
      profile(5, 'E', {}),
    ])
    expect(groups.map((g) => g.kind)).toEqual(['steady', 'pressure', 'empty'])
    const [steady, pressure, empty] = groups
    expect(steady.rows.map((r) => r.figures)).toEqual(['19 °C · 10 days', '20 °C · 11 days', '19 °C · 10 days'])
    expect(steady.rows.map((r) => r.same)).toEqual([undefined, 'Nearly the same as “A”.', 'The same as “A”.'])
    expect(pressure.rows[0].figures).toMatch(/^20 °C · 7 days · up to 12 psi/)
    expect(empty.rows[0].figures).toBe('No steps')
  })
})

describe('mash', () => {
  it.each([
    ['62 °C', [rest(62, 60)], 'dry'],
    ['66 °C', [rest(66, 60)], 'middle'],
    ['69 °C', [rest(69, 60)], 'full'],
    ['the longest rest', [rest(52, 15), rest(63, 45), rest(72, 20), rest(78, 5)], 'dry'],
    ['the first of two as long', [rest(62, 30), rest(72, 30)], 'dry'],
    ['only a sparge and a boil', [rest(76, 60), rest(100, 60)], 'empty'],
    ['nothing', [], 'empty'],
  ])('%s', (_, steps, kind) => expect(mashKind(steps)).toBe(kind))

  it('leaves out the sparge and the boil some files hold', () => {
    const steps = [rest(66, 60), rest(77, 10), rest(76, 45), rest(100, 60)]
    expect(mashCurve(steps).map((s) => s.temperature)).toEqual([66, 77])
    expect(mashExtras(steps)).toEqual(['Mash out'])
    expect(mashExtras([rest(50, 10), rest(66, 60)])).toEqual(['Protein rest'])
  })

  it('goes by the temperature, not by a rest called "Mash-out"', () => {
    expect(mashExtras([rest(66, 60), rest(72, 10, { name: 'Mash-out' })])).toEqual([])
  })

  it('takes a profile the server sent without steps', () => {
    const { groups, low } = mashList([{ id: '1', name: 'Old' }])
    expect(groups.map((g) => [g.kind, g.rows[0].figures])).toEqual([['empty', 'No steps']])
    expect(low).toBe(45)
  })
})

describe('water', () => {
  it.each([
    ['nothing in it', {}, 'soft'],
    ['Pilsen', { calcium: '7.0', sulfate: '5.0', chloride: '5.0', bicarbonate: '25.0' }, 'soft'],
    ['much sulfate', { calcium: 100, sulfate: 200, chloride: 50 }, 'crisp'],
    ['much chloride', { calcium: 100, sulfate: 50, chloride: 150 }, 'round'],
    ['as much of both', { calcium: 60, sulfate: 75, chloride: 60 }, 'balanced'],
    ['hard, with hardly any of either', { calcium: 80, sulfate: 12, chloride: 4 }, 'balanced'],
    ['much bicarbonate', { calcium: 120, sulfate: 55, chloride: 20, bicarbonate: 300 }, 'dark'],
  ])('%s', (_, ions, character) => expect(waterCharacter(ions)).toBe(character))

  it('locks the app\'s own profiles and says which is which', () => {
    const row = (over: object) => ({ calcium: 100, sulfate: '200.00', chloride: 50, bicarbonate: 0, is_default: false, profile_type: 'source', ...over }) as unknown as WaterProfileRow
    const { groups, max } = waterList([row({ id: 1, name: 'Tap' }), row({ id: 2, name: 'Burton', profile_type: 'target', is_default: true })])
    const [tap, burton] = groups[0].rows
    expect([tap.locked, tap.badges]).toEqual([false, ['Source water']])
    expect([burton.locked, burton.badges]).toEqual([true, ['Target water', 'Default']])
    expect(tap.figures).toBe('Sulfate 200 · Chloride 50 · Calcium 100 · Bicarbonate 0 ppm')
    expect(max).toBe(200)
  })
})

describe('side by side', () => {
  it('keeps the order of the kinds and drops the empty ones', () => {
    expect(groupByKind([1, 2, 3], ['even', 'none', 'odd'], (n) => (n % 2 ? 'odd' : 'even'))).toEqual([
      { kind: 'even', items: [2] },
      { kind: 'odd', items: [1, 3] },
    ])
  })

  it('does not chain small differences into "the same"', () => {
    const curve = (t: number) => [{ name: '', temperature: t, hold: 10, ramp: 0 }]
    const same = sameCurves([18, 19, 20, 20].map(curve), 1, 2)
    // 19 is like 18, 20 is not; the last is the same as the first 20.
    expect([...same]).toEqual([[1, { index: 0, exact: false }], [3, { index: 2, exact: true }]])
  })

  it('counts the whole length, not only each step', () => {
    const curve = (hold: number) => [19, 21, 3].map((temperature) => ({ name: '', temperature, hold, ramp: 0 }))
    // One day less in each of three steps is three days less.
    expect(sameCurves([curve(4), curve(3)], 1, 2).size).toBe(0)
  })

  it('reads two steps at one temperature as one', () => {
    const a = [{ name: '', temperature: 19, hold: 14, ramp: 0 }]
    const b = [{ name: '', temperature: 19, hold: 7, ramp: 0 }, { name: '', temperature: 19, hold: 7, ramp: 0 }]
    expect(sameCurves([a, b], 1, 2).get(1)).toEqual({ index: 0, exact: true })
  })
})
