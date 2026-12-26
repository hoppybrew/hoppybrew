/**
 * What sets one fermentation, mash or water profile apart from the next, and
 * what it does to the beer (#209).
 *
 * Read from the temperatures and the times, never from the names: many
 * imported files call a rest at 72 °C "Mash-out" and hold the sparge and the
 * boil as mash steps.
 */
import type { ProfileStep } from '@/composables/profileTemperatureChart'
import { waterCharacter, type WaterCharacter, type WaterIons } from '@/lib/waterCharacter'
import { tx } from '@/lib/translate'

export interface ProfileKind {
  title: string
  /** What it does to the beer, and why. */
  result: string
}

// ------------------------------------------------------------ fermentation

export type FermentationKind = 'steady' | 'warm' | 'crash' | 'lager' | 'pressure' | 'hot' | 'empty'

export interface FermentationStepLike {
  name?: string | null
  step_type?: string | null
  temperature?: number | string | null
  duration_days?: number | null
  ramp_days?: number | null
}

/** Colder than this the yeast rests and sinks. */
const COLD = 7
const LAGER_TO = 14
const HOT_FROM = 25

const usable = (temperature: unknown) => temperature != null && temperature !== '' && Number.isFinite(Number(temperature))

/** The steps that take time, as the curve draws them. */
export const fermentationCurve = (steps: readonly FermentationStepLike[] = []): ProfileStep[] =>
  steps
    .filter((s) => usable(s.temperature) && (Number(s.duration_days) || 0) + (Number(s.ramp_days) || 0) > 0)
    .map((s) => ({
      name: s.name || s.step_type || '',
      temperature: Number(s.temperature),
      hold: Number(s.duration_days) || 0,
      ramp: Number(s.ramp_days) || 0,
    }))

export function fermentationKind(steps: readonly FermentationStepLike[] = [], pressurized = false): FermentationKind {
  const curve = fermentationCurve(steps)
  if (!curve.length) return 'empty'
  const [first, ...later] = curve
  if (first.temperature <= LAGER_TO) return 'lager'
  if (pressurized) return 'pressure'
  const cold = later.findIndex((s) => s.temperature <= COLD)
  const beforeCold = cold < 0 ? later : later.slice(0, cold)
  // Bottles kept warm to get their bubbles are not fermenting hot.
  const fermenting = fermentationCurve(steps.filter((s) => !/condition|carbonat/i.test(s.step_type ?? '')))
  if (fermenting.some((s) => s.temperature >= HOT_FROM)) return 'hot'
  if (beforeCold.some((s) => s.temperature > first.temperature)) return 'warm'
  return cold < 0 ? 'steady' : 'crash'
}

export const FERMENTATION_KINDS: FermentationKind[] = ['steady', 'warm', 'crash', 'lager', 'pressure', 'hot', 'empty']

export const fermentationKindText = (kind: FermentationKind): ProfileKind =>
  ({
    steady: {
      title: tx('Steady temperature'),
      result: tx('The simplest plan. Warmer yeast makes more fruity flavours, cooler yeast a cleaner beer. One degree or a few days more is hard to taste.'),
    },
    warm: {
      title: tx('Warm finish'),
      result: tx('A cleaner beer. The last warm days help the yeast finish and take back butter and green apple flavours. Cold afterwards makes it clear.'),
    },
    crash: {
      title: tx('Cold finish'),
      result: tx('A clearer beer. In the cold, yeast and hops sink to the bottom before you bottle or keg.'),
    },
    lager: {
      title: tx('Lager: cold and slow'),
      result: tx('Very clean and crisp. Lager yeast works cold and slowly, a few warm days remove butter flavours, and weeks in the cold make it smooth.'),
    },
    pressure: {
      title: tx('Under pressure'),
      result: tx('Fairly clean although it is warm and fast. Pressure holds the fruity flavours down, and the beer gets its bubbles on the way.'),
    },
    hot: {
      title: tx('Hot'),
      result: tx('Fruity or spicy, and done in days. Only for yeast made for it, such as kveik and saison; others give harsh flavours here.'),
    },
    empty: {
      title: tx('Nothing in it yet'),
      result: tx('These have no step that takes any time. Open one to fill it in, or delete it.'),
    },
  })[kind]

// -------------------------------------------------------------------- mash

export type MashKind = 'dry' | 'middle' | 'full' | 'empty'

export interface MashStepLike {
  name?: string | null
  step_temp?: number | string | null
  step_time?: number | null
  ramp_time?: number | null
}

const MASH_OUT_FROM = 75
/** Hotter than a mash gets: the way to the boil, and the boil. */
const MASH_TO = 80
/** A mash out takes minutes. Longer than this is the sparge. */
const MASH_OUT_MINUTES = 30

/** The mash itself: without the sparge and the boil some files hold too. */
export const mashCurve = (steps: readonly MashStepLike[] = []): ProfileStep[] =>
  steps
    .filter((s) => usable(s.step_temp) && Number(s.step_temp) <= MASH_TO)
    .filter((s) => Number(s.step_temp) < MASH_OUT_FROM || (Number(s.step_time) || 0) <= MASH_OUT_MINUTES)
    .map((s) => ({
      name: s.name || '',
      temperature: Number(s.step_temp),
      hold: Number(s.step_time) || 0,
      ramp: Number(s.ramp_time) || 0,
    }))

/** By the longest rest where starch turns into sugar; the first of two as long. */
export function mashKind(steps: readonly MashStepLike[] = []): MashKind {
  const rests = mashCurve(steps).filter((s) => s.hold > 0 && s.temperature >= 58 && s.temperature < MASH_OUT_FROM)
  if (!rests.length) return 'empty'
  const main = rests.reduce((longest, s) => (s.hold > longest.hold ? s : longest))
  if (main.temperature < 65) return 'dry'
  return main.temperature < 68 ? 'middle' : 'full'
}

export const MASH_KINDS: MashKind[] = ['dry', 'middle', 'full', 'empty']

export const mashKindText = (kind: MashKind): ProfileKind =>
  ({
    dry: {
      title: tx('Drier beer'),
      result: tx('Main rest below 65 °C. The malt gives more sugar the yeast can eat, so the beer gets drier and a little stronger.'),
    },
    middle: {
      title: tx('In between'),
      result: tx('Main rest at 65 to 67 °C. Neither dry nor sweet: the usual choice for most beers.'),
    },
    full: {
      title: tx('Fuller beer'),
      result: tx('Main rest at 68 °C or more. More of the sugar is too big for the yeast, so the beer stays fuller and sweeter.'),
    },
    empty: {
      title: tx('No main rest'),
      result: tx('No step between 58 and 74 °C, where the malt gives its sugar. Open one to fill it in, or delete it.'),
    },
  })[kind]

/** What it has besides the main rest. */
export function mashExtras(steps: readonly MashStepLike[] = []): string[] {
  const curve = mashCurve(steps).filter((s) => s.hold > 0)
  const extras: string[] = []
  if (curve.some((s) => s.temperature >= 45 && s.temperature < 58)) extras.push(tx('Protein rest'))
  if (curve.some((s) => s.temperature >= MASH_OUT_FROM)) extras.push(tx('Mash out'))
  return extras
}

// ------------------------------------------------------------------- water

export type WaterKind = WaterCharacter
export const WATER_KINDS: WaterKind[] = ['soft', 'crisp', 'balanced', 'round', 'dark']
export const waterKind = (water: WaterIons): WaterKind => waterCharacter(water)

export const waterKindText = (kind: WaterKind): ProfileKind =>
  ({
    soft: {
      title: tx('Soft'),
      result: tx('Hardly any minerals. Right for a delicate pale lager, and the best water to add brewing salts to.'),
    },
    crisp: {
      title: tx('Dry and crisp'),
      result: tx('Much more sulfate than chloride. The bitterness stands out and the finish is dry: IPA, pale ale, bitter.'),
    },
    balanced: {
      title: tx('Balanced'),
      result: tx('About as much sulfate as chloride. Malt and hops get the same room: amber and Belgian beers, everyday ales.'),
    },
    round: {
      title: tx('Round and full'),
      result: tx('Much more chloride than sulfate. The beer feels soft and full: hazy IPA, sweet stout.'),
    },
    dark: {
      title: tx('For dark beers'),
      result: tx('A lot of bicarbonate. It balances the acid of dark malt; a pale beer gets dull and harsh with it.'),
    },
  })[kind]

// ------------------------------------------------------------- side by side

export interface ProfileGroup<T, K extends string> {
  kind: K
  items: T[]
}

/** The profiles by kind, in the order of `kinds`, without the empty groups. */
export const groupByKind = <T, K extends string>(items: readonly T[], kinds: readonly K[], kindOf: (item: T) => K) =>
  kinds
    .map((kind): ProfileGroup<T, K> => ({ kind, items: items.filter((item) => kindOf(item) === kind) }))
    .filter((group) => group.items.length > 0)

/** Two steps at one temperature are one step in the beer. */
const joined = (curve: readonly ProfileStep[]) =>
  curve.reduce<ProfileStep[]>((steps, s) => {
    const last = steps.at(-1)
    if (last && last.temperature === s.temperature) last.hold += s.hold + (s.ramp ?? 0)
    else steps.push({ ...s, ramp: s.ramp ?? 0 })
    return steps
  }, [])

/**
 * For each curve that is (nearly) the same as an earlier one: which, and
 * whether it is exactly the same. An earlier one that is itself a copy is not
 * pointed at, so that a row of small steps does not end up "the same".
 */
export function sameCurves(curves: readonly ProfileStep[][], degrees: number, time: number) {
  const plain = curves.map(joined)
  const found = new Map<number, { index: number; exact: boolean }>()
  plain.forEach((curve, i) => {
    if (!curve.length) return
    const apart = (other: ProfileStep[]) => {
      if (other.length !== curve.length) return null
      const t = Math.max(...curve.map((s, n) => Math.abs(s.temperature - other[n].temperature)))
      const d = Math.max(...curve.map((s, n) => Math.max(Math.abs(s.hold - other[n].hold), n ? Math.abs(s.ramp! - other[n].ramp!) : 0)))
      const total = Math.abs(curveLength(curve) - curveLength(other))
      return t <= degrees && d <= time && total <= time ? t + d : null
    }
    let best: { index: number; apart: number } | null = null
    for (let j = 0; j < i; j++) {
      const difference = found.has(j) ? null : apart(plain[j])
      if (difference != null && (!best || difference < best.apart)) best = { index: j, apart: difference }
    }
    if (best) found.set(i, { index: best.index, exact: best.apart === 0 })
  })
  return found
}

export const sameCurveText = (name: string, exact: boolean) =>
  exact ? tx('The same as “{0}”.', [name]) : tx('Nearly the same as “{0}”.', [name])

/** "19 → 21 → 3 °C": the temperatures it goes through. */
export const temperatureTrail = (curve: readonly ProfileStep[]) =>
  `${joined(curve).map((s) => s.temperature).join(' → ')} °C`

/** How long it takes, in the unit of the curve. The first step has no ramp. */
export const curveLength = (curve: readonly ProfileStep[]) =>
  curve.reduce((sum, s, i) => sum + s.hold + (i ? (s.ramp ?? 0) : 0), 0)
