/**
 * Reading the flavour wheels: lookups and search. What a tasting stores of
 * them is in `tasted.ts`.
 *
 * A flavour is described once (`data.ts` for beer, `more.ts` for what beer
 * does not have) and has a place on the wheel of one or more drinks, with a
 * verdict and a note for each: butter is a fault in beer and welcome in wine.
 * Nothing here knows a flavour by name. No Vue, no network.
 */
import { isTranslated, tx } from '@/lib/translate'
import { FLAVOUR_FIELDS, inLanguage } from '@/lib/translateContent'
import { FLAVOUR_SOURCES as BEER_WHEEL } from './data'
import { FLAVOUR_DRINKS, type FlavourDrink } from './drinks'
import { MORE_FLAVOURS } from './more'
import type { Advice, Flavour, FlavourEntry, FlavourPart, FlavourVerdict, MoreFlavour, WheelPlace, WheelSource } from './types'
import { CIDER_WHEEL } from './wheels/cider'
import { WHISKY_WHEEL } from './wheels/whisky'
import { WINE_WHEEL } from './wheels/wine'

export { DRINKS, FLAVOUR_DRINKS, drinkOf, isFlavourDrink, type FlavourDrink } from './drinks'
export type { Advice, Confusion, Flavour, FlavourPart, FlavourVerdict } from './types'

/** The wheels that say what a flavour means in their drink, as they are written. */
export const DRINK_WHEELS: Readonly<Record<Exclude<FlavourDrink, 'beer'>, readonly WheelSource[]>> = {
  cider: CIDER_WHEEL,
  wine: WINE_WHEEL,
  whisky: WHISKY_WHEEL,
}

/** A translated name can need a short one of its own. */
const withShort = <T extends { name: string; short?: string }>(entry: T, english: string): T =>
  isTranslated(`${english}##short`) ? { ...entry, short: tx(`${english}##short`) } : entry

/** In the chosen language, with that language's short name. */
const translated = <T extends { name: string; short?: string }>(entry: T): T => withShort(inLanguage(entry, FLAVOUR_FIELDS), entry.name)

/** What brewers call it in this language, next to the English words. */
const moreWords = (key: string) => (isTranslated(`${key}##synonyms`) ? tx(`${key}##synonyms`).split(', ') : [])

type Described = FlavourEntry | MoreFlavour
/** Every flavour of every drink by its key, in the chosen language. */
const DESCRIBED: ReadonlyMap<string, Described> = new Map(
  [...BEER_WHEEL.flatMap((source) => source.groups.flatMap((group) => group.flavours)), ...MORE_FLAVOURS].map((flavour: Described) => {
    const synonyms = [...moreWords(flavour.key), ...(isTranslated(flavour.name) ? [tx(flavour.name).toLowerCase()] : []), ...flavour.synonyms]
    return [flavour.key, { ...translated(flavour), synonyms }]
  })
)

/** What to do about a flavour that is not wanted there. */
function adviceFor(place: WheelPlace, drink: FlavourDrink, general: Advice | undefined): Advice | undefined {
  if (!place.now) return drink === 'cider' && place.verdict !== 'welcome' ? general : undefined
  // Its own word on safety is no warning; the beer card's can be one.
  return place.safe ? { safe: place.safe, now: place.now } : general && { safe: general.safe, danger: general.danger, now: place.now }
}

function partsOf(drink: FlavourDrink): FlavourPart[] {
  if (drink === 'beer') {
    return BEER_WHEEL.map((source) =>
      part(source, source.groups, ({ flavours }) => flavours, ({ key }) => {
        const { belongs, ...flavour } = DESCRIBED.get(key) as FlavourEntry
        return { ...flavour, note: belongs }
      }, drink)
    )
  }
  return DRINK_WHEELS[drink].map((source) =>
    part(source, source.groups, ({ places }) => places, (written) => {
      const place = inLanguage(written, FLAVOUR_FIELDS)
      const { from: _from, belongs: _belongs, trouble, cider, ...flavour } = DESCRIBED.get(place.key) as FlavourEntry
      return {
        ...flavour,
        verdict: place.verdict,
        note: place.note ?? cider ?? '',
        trouble: adviceFor(place, drink, trouble),
      }
    }, drink)
  )
}

type Placed = 'drink' | 'sourceKey' | 'sourceName' | 'groupKey' | 'groupName'
type Names = { key: string; name: string; short?: string }
/** One source of a wheel, each of its flavours knowing where it stands. */
function part<G extends Names, P>(
  { key, name, short, icon, about }: Omit<FlavourPart, 'groups'>,
  groups: readonly G[],
  placesOf: (group: G) => readonly P[],
  read: (place: P) => Omit<Flavour, Placed>,
  drink: FlavourDrink
): FlavourPart {
  const source = translated({ key, name, short, icon, about })
  return {
    ...source,
    groups: groups.map((written) => {
      const group = translated<Names>({ key: written.key, name: written.name, short: written.short })
      const place = { drink, sourceKey: key, sourceName: source.name, groupKey: group.key, groupName: group.name }
      return { ...group, flavours: placesOf(written).map((one) => ({ ...read(one), ...place })) }
    }),
  }
}

const perDrink = <T>(make: (drink: FlavourDrink) => T): Readonly<Record<FlavourDrink, T>> =>
  Object.fromEntries(FLAVOUR_DRINKS.map((drink) => [drink, make(drink)])) as Record<FlavourDrink, T>

const PARTS = perDrink(partsOf)
const LISTS = perDrink((drink): readonly Flavour[] => PARTS[drink].flatMap((source) => source.groups.flatMap((group) => group.flavours)))
const BY_KEY = perDrink((drink) => new Map(LISTS[drink].map((flavour) => [flavour.key, flavour])))

/** The wheel of a drink: where its flavours come from, clockwise. */
export const sourcesOf = (drink: FlavourDrink): readonly FlavourPart[] => PARTS[drink]
/** Every flavour of a drink, in the order of its wheel. */
export const flavoursOf = (drink: FlavourDrink): readonly Flavour[] => LISTS[drink]

/** The flavour a key names on the wheel of one drink, or null. */
export const flavourIn = (key: unknown, drink: FlavourDrink): Flavour | null => (typeof key === 'string' ? BY_KEY[drink].get(key) ?? null : null)

/**
 * The flavour a key names: as it is in `drink`, or in the first drink that has
 * it. Null for a key from a newer HoppyBrew, which is no error.
 */
export function flavourByKey(key: unknown, drink: FlavourDrink = 'beer'): Flavour | null {
  for (const one of [drink, ...FLAVOUR_DRINKS]) {
    const flavour = flavourIn(key, one)
    if (flavour) return flavour
  }
  return null
}

/** The beer wheel has a few flavours of cider, which say nothing about beer. */
const OF_CIDER = 'cider'

/** The same flavour in the other drinks that have it. */
export const elsewhere = ({ key, drink }: Pick<Flavour, 'key' | 'drink'>): Flavour[] =>
  FLAVOUR_DRINKS.flatMap((other) => {
    const flavour = other === drink ? null : flavourIn(key, other)
    return flavour && !(other === 'beer' && flavour.groupKey === OF_CIDER) ? [flavour] : []
  })

/** The verdict in words and as an icon: never told by colour alone. */
export const VERDICTS: Readonly<Record<FlavourVerdict, { label: string; icon: string; mark: string }>> = {
  welcome: { label: tx('Welcome##flavour'), icon: 'lucide:circle-check', mark: '' },
  depends: { label: tx('Depends on the style'), icon: 'lucide:circle-help', mark: '?' },
  fault: { label: tx('A fault'), icon: 'lucide:triangle-alert', mark: '!' },
}

/** What to call a stored key; one this version does not know is spelled out. */
export function flavourName(key: string): string {
  const known = DESCRIBED.get(key)
  if (known) return known.name
  const words = key.replace(/[-_]+/g, ' ').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key
}

/** Lower case, no accents, one space between words: "Crème-brûlée" is "creme brulee". */
export const searchText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** How well one word or phrase matches: 0 is best, null is no match. */
function rank(text: string, query: string): number | null {
  if (text === query) return 0
  if (text.startsWith(query)) return 1
  return text.includes(` ${query}`) ? 2 : null
}

const INDEX = perDrink((drink) =>
  LISTS[drink].map((flavour) => ({
    flavour,
    name: searchText(flavour.name),
    words: [...flavour.synonyms, flavour.term?.word ?? '', flavour.key].map(searchText).filter(Boolean),
    description: searchText(`${flavour.like} ${flavour.groupName} ${flavour.sourceName}`),
  }))
)

/** One search hit; `via` is the synonym that matched when the name did not. */
export interface FlavourHit {
  flavour: Flavour
  via: string | null
}

/**
 * Flavours for what somebody typed, best match first: the name, then the
 * other words for it, then the description. "it tastes like butter" is
 * searched word by word when the whole phrase finds nothing.
 *
 * What the wheel of `drink` does not have is looked for on the others; such a
 * hit says so in `flavour.drink`.
 */
export function searchFlavours(query: string, drink: FlavourDrink = 'beer'): FlavourHit[] {
  const wanted = searchText(query)
  if (!wanted) return []
  const here = searchWheel(wanted, drink)
  if (here.length) return here
  const hits = FLAVOUR_DRINKS.filter((other) => other !== drink).flatMap((other) => searchWheel(wanted, other))
  return hits.filter(({ flavour }, i) => hits.findIndex((hit) => hit.flavour.key === flavour.key) === i)
}

function searchWheel(wanted: string, drink: FlavourDrink): FlavourHit[] {
  const whole = searchPhrase(wanted, drink)
  if (whole.length || !wanted.includes(' ')) return whole
  // A flavour that several of the words find goes first.
  const found = new Map<string, { hit: FlavourHit; words: number }>()
  for (const word of wanted.split(' ')) {
    if (word.length <= 2 || FILLER.has(word)) continue
    for (const hit of searchPhrase(word, drink)) {
      const entry = found.get(hit.flavour.key)
      if (entry) entry.words += 1
      else found.set(hit.flavour.key, { hit, words: 1 })
    }
  }
  return [...found.values()].sort((a, b) => b.words - a.words).map(({ hit }) => hit)
}

const FILLER = new Set(
  tx('the and but for with beer cider wine whisky tastes taste tasted tasting like smells smell smelled bit little very too much some something kind has have had was its this that from').split(' ')
)

function searchPhrase(wanted: string, drink: FlavourDrink): FlavourHit[] {
  return INDEX[drink].flatMap(({ flavour, name, words, description }) => {
    const byName = rank(name, wanted)
    if (byName !== null) return [{ flavour, via: null, score: byName }]
    let best: { word: string; score: number } | null = null
    for (const word of words) {
      const score = rank(word, wanted)
      if (score !== null && (!best || score < best.score)) best = { word, score }
    }
    if (best) return [{ flavour, via: synonymAsWritten(flavour, best.word), score: best.score + 0.5 }]
    // Three letters at least: "of" is in most descriptions.
    return wanted.length > 2 && rank(description, wanted) !== null ? [{ flavour, via: null, score: 9 }] : []
  })
    .sort((a, b) => a.score - b.score)
    .map(({ flavour, via }) => ({ flavour, via }))
}

/** The synonym as the content spells it, for "also called ...". */
function synonymAsWritten(flavour: Flavour, word: string): string | null {
  return [...flavour.synonyms, flavour.term?.word ?? ''].find((synonym) => searchText(synonym) === word) ?? null
}
