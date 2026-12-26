/**
 * Brew again: what was changed last time, in words. No Vue, no network.
 * The requests are in `composables/useBrewAgain.ts`, the shapes come from
 * `GET /batches/{id}/brew-again`.
 */
import { tx } from '@/lib/translate'
import { plural } from '@/lib/plural'
import { shownNumber } from '@/lib/numbers'

export interface IngredientSide {
  amount: number | null
  unit: 'kg' | 'g' | 'ml' | 'pkg' | null
  display: string | null
  use: string | null
  /** Minutes. */
  time: number | null
  alpha: number | null
}

export interface BrewedChange {
  kind: 'fermentable' | 'hop' | 'yeast' | 'misc'
  name: string
  /** Null: it was added on the day. */
  planned: IngredientSide | null
  /** Null: it was left out. */
  brewed: IngredientSide | null
}

export interface ComesAlong {
  what: 'equipment' | 'mash' | 'water' | 'source_water' | 'target_water' | 'fermentation'
  id: number
  name: string | null
}

export interface BrewAgain {
  batch_id: number
  batch_number: number | null
  brew_date: string | null
  batch_size: number | null
  brewer: string | null
  recipe_name: string | null
  original: { id: number; name: string | null } | null
  original_edited_since: boolean
  changes: BrewedChange[]
  comes_along: ComesAlong[]
  /** As `POST /batches` takes them. */
  profiles: Record<string, unknown>
  next_batch_number: number
  recipes_made: string[]
}

const DAY = 24 * 60

function amountText({ amount, unit, display }: IngredientSide): string {
  if (display && unit === null) return display
  if (amount === null) return tx('no amount')
  if (unit === 'kg') return tx('{0} kg', [shownNumber(amount, { atMost: 2 })])
  const text = shownNumber(amount, { atMost: amount < 10 ? 1 : 0 })
  if (unit === 'pkg') return `${text} ${amount === 1 ? tx('pack') : tx('packs')}`
  return unit ? `${text} ${unit}` : text
}

// Not said: an empty text, which is not a change either.
const useText = ({ use }: IngredientSide) => (use ? tx(use) : '')
function timeText({ use, time }: IngredientSide): string {
  if (time === null) return ''
  if (use === 'Dry Hop' && time >= DAY) return plural(Math.round((time / DAY) * 10) / 10, 'day')
  return tx('{0} min', [shownNumber(time, { atMost: 0 })])
}
const alphaText = ({ alpha }: IngredientSide) =>
  alpha === null ? '' : `${shownNumber(alpha, { atMost: 1 })} % α`

/** What the line is called: "Citra, Dry Hop", as one hop can go in twice. */
export function changeName({ kind, name, planned, brewed }: BrewedChange): string {
  const use = (brewed ?? planned)?.use
  return kind === 'hop' && use ? `${name}, ${tx(use)}` : name
}

/** "60 g" and "90 g"; with an amount that stayed, what did change: "60 min". */
export function changeText({ planned, brewed }: BrewedChange): { before: string; after: string } {
  if (!planned) return { before: '', after: tx('{0}, added', [amountText(brewed!)]) }
  if (!brewed) return { before: amountText(planned), after: tx('left out') }
  const before: string[] = []
  const after: string[] = []
  const say = (text: (side: IngredientSide) => string) => {
    const [was, became] = [text(planned), text(brewed)]
    if (!was || !became || was === became) return
    before.push(was)
    after.push(became)
  }
  say(amountText)
  say(useText)
  say(timeText)
  say(alphaText)
  // Too small a difference to show: both say the amount.
  if (!before.length) return { before: amountText(planned), after: amountText(brewed) }
  return { before: before.join(', '), after: after.join(', ') }
}

export const comesAlongLabel = (what: ComesAlong['what']): string =>
  ({
    equipment: tx('Equipment'),
    mash: tx('Mash'),
    water: tx('Water'),
    source_water: tx('Source water'),
    target_water: tx('Target water'),
    fermentation: tx('Fermentation'),
  })[what]

/** `name`, or "name (2)" when a recipe made from this batch has it already. */
export function freeName(name: string, taken: readonly string[]): string {
  const used = new Set(taken)
  let candidate = name
  for (let n = 2; used.has(candidate); n++) candidate = `${name} (${n})`
  return candidate
}

/** What the new recipe is called until the brewer says otherwise. */
export function recipeNameFor(info: BrewAgain, amounts: 'brewed' | 'original'): string {
  const recipe = info.recipe_name || tx('Recipe')
  const name =
    amounts === 'brewed' ? tx('{0}, batch {1}', [recipe, info.batch_number ?? info.batch_id]) : tx('{0}, my version', [recipe])
  return freeName(name, info.recipes_made)
}
