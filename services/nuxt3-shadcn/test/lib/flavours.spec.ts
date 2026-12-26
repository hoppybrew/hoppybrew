/**
 * The flavour wheels' content and how it is found (lib/flavours).
 *
 * The content is written by hand, so the rules a reader depends on are held
 * here: every flavour is complete, every fault says why it happens, whether it
 * is safe and what to do, every cross-reference leads somewhere, and the
 * words a beginner would type find the right card.
 *
 * `services/backend/tests/fixtures/flavour_keys_contract.json` lists the keys;
 * the backend's `test_batch_taste_flavours.py` holds its own list to it. A key
 * is stored on batches, so one that disappears from the file is a bug.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DRINKS, FLAVOUR_DRINKS, drinkOf, elsewhere, flavourByKey, flavourIn, flavourName, flavoursOf, searchFlavours, sourcesOf } from '@/lib/flavours'
import { FLAVOUR_SOURCES as BEER_CONTENT } from '@/lib/flavours/data'
import { MORE_FLAVOURS } from '@/lib/flavours/more'
import { readTastedFlavours, tastedText } from '@/lib/flavours/tasted'
import { FINDER_CONTENT, finderFor, isQuestion, type FinderAnswer, type FinderQuestion } from '@/lib/flavours/finder'
import type { FlavourEntry, MoreFlavour } from '@/lib/flavours/types'
import { INK, SOURCE_HUES, contrast, fadedFill, inkOn, inkOverLit, litFill, segmentFill } from '@/lib/flavours/palette'
import { HALF, anglesFor, arcPath, fontPixels, labelFor, litOuter, mixAngles, nodesOf, ringsFor, splitName, textWidth } from '@/lib/flavours/wheel'

const contract = JSON.parse(
  readFileSync(resolve(__dirname, '../../../backend/tests/fixtures/flavour_keys_contract.json'), 'utf-8')
) as { keys: string[] }

const FLAVOURS = flavoursOf('beer')
const WINE_AND_CO = FLAVOUR_DRINKS.filter((drink) => drink !== 'beer')
/** Every flavour once, as it is written. */
const DESCRIBED: readonly (FlavourEntry | MoreFlavour)[] = [...BEER_CONTENT.flatMap((source) => source.groups.flatMap((group) => group.flavours)), ...MORE_FLAVOURS]

const keysOf = (query: string) => searchFlavours(query).map((hit) => hit.flavour.key)

describe('the content', () => {
  it('has the keys the backend accepts, each once', () => {
    expect(DESCRIBED.map((flavour) => flavour.key)).toEqual(contract.keys)
    expect(new Set(contract.keys).size).toBe(contract.keys.length)
  })

  it('has every place a flavour can come from', () => {
    expect(sourcesOf('beer').map((source) => source.key).sort()).toEqual(
      ['faults', 'hops', 'malt', 'mouthfeel', 'sugar-fruit', 'water', 'wood-alcohol', 'yeast']
    )
    for (const source of FLAVOUR_DRINKS.flatMap(sourcesOf)) {
      expect(source.about, source.key).toMatch(/\.$/)
      expect(source.icon, source.key).toMatch(/^lucide:/)
      expect(SOURCE_HUES[source.key], source.key).toBeDefined()
      expect(new Set(source.groups.map((group) => group.key)).size).toBe(source.groups.length)
    }
  })

  it('names every flavour differently', () => {
    const names = DESCRIBED.map((flavour) => flavour.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it.each(DESCRIBED.map((flavour) => [flavour.key, flavour] as const))('%s is complete', (key, flavour) => {
    expect(key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    // Longer names do not fit a segment of the wheel.
    expect(flavour.name.length).toBeLessThanOrEqual(22)
    for (const text of 'belongs' in flavour ? [flavour.like, flavour.from, flavour.belongs] : [flavour.like]) expect(text).toMatch(/^[A-Z].*[.)]$/)
    expect(flavour.synonyms.length).toBeGreaterThan(0)
    for (const synonym of flavour.synonyms) expect(synonym).toBe(synonym.toLowerCase())
    expect(new Set(flavour.synonyms).size).toBe(flavour.synonyms.length)
    for (const other of flavour.confused ?? []) {
      expect(flavourByKey(other.key), `${key} -> ${other.key}`).not.toBeNull()
      expect(other.key).not.toBe(key)
      expect(other.tell).toMatch(/[.?]$/)
    }
  })

  const unwelcome = FLAVOURS.filter((flavour) => flavour.verdict !== 'welcome')
  it.each(unwelcome.map((flavour) => [flavour.key, flavour] as const))(
    '%s says why it happens, whether it is safe and what to do',
    (_key, flavour) => {
      const trouble = flavour.trouble!
      expect(trouble).toBeDefined()
      expect(trouble.causes!.length).toBeGreaterThan(0)
      expect(trouble.now.length).toBeGreaterThan(0)
      expect(trouble.next!.length).toBeGreaterThan(0)
      for (const text of [trouble.safe, trouble.fades, ...trouble.causes!, ...trouble.now, ...trouble.next!]) {
        expect(text).toMatch(/^[A-Z].*[.?]$/)
      }
    }
  )

  it('explains the common faults', () => {
    const faults = FLAVOURS.filter((flavour) => flavour.verdict === 'fault').map((flavour) => flavour.key)
    expect(faults).toEqual(
      expect.arrayContaining([
        'butter', 'green-apple', 'sweetcorn', 'medicine', 'plaster', 'hot-alcohol', 'cardboard', 'skunk',
        'sour-infection', 'dry-tea', 'metal', 'meaty', 'rotten-egg', 'cheesy', 'goaty', 'grassy', 'musty', 'soapy',
      ])
    )
  })

  it('has flavours of cider', () => {
    expect(FLAVOURS.filter((flavour) => flavour.groupKey === 'cider').length).toBeGreaterThanOrEqual(4)
    expect(flavourByKey('mouse')?.cider).toBeTruthy()
  })
})

describe('the four drinks', () => {
  it('each have a wheel, words of their own and four steps to taste them', () => {
    expect(FLAVOUR_DRINKS).toEqual(['beer', 'cider', 'wine', 'whisky'])
    for (const drink of FLAVOUR_DRINKS) {
      expect(flavoursOf(drink).length, drink).toBeGreaterThanOrEqual(40)
      expect(DRINKS[drink].steps).toHaveLength(4)
    }
    expect(['beer', 'wine', 'mead', null, undefined].map(drinkOf)).toEqual(['beer', 'wine', 'beer', 'beer', 'beer'])
  })

  it('use every flavour that beer does not have, and none that nobody described', () => {
    const placed = new Set(WINE_AND_CO.flatMap((drink) => flavoursOf(drink).map((flavour) => flavour.key)))
    expect(MORE_FLAVOURS.filter(({ key }) => !placed.has(key))).toEqual([])
    for (const key of placed) expect(contract.keys).toContain(key)
  })

  it.each(WINE_AND_CO)('%s says of every flavour what it means there, and what to do about a fault', (drink) => {
    const list = flavoursOf(drink)
    expect(new Set(list.map((flavour) => flavour.key)).size).toBe(list.length)
    for (const { key, note, verdict, trouble } of list) {
      expect(note, key).toMatch(/^[A-Z].*[.?]$/)
      if (verdict === 'welcome') expect(trouble, key).toBeUndefined()
      // Who made the cider can always do something; of a bought bottle a "depends" is only a matter of taste.
      if (verdict === 'fault' || (drink === 'cider' && verdict !== 'welcome')) {
        expect(trouble?.now.length, key).toBeGreaterThan(0)
        for (const text of [trouble!.safe, ...trouble!.now]) expect(text, key).toMatch(/^[A-Z].*[.?]$/)
      }
    }
  })

  it('judge the same flavour each in their own way', () => {
    expect(FLAVOUR_DRINKS.map((drink) => flavourIn('butter', drink)?.verdict)).toEqual(['fault', 'depends', 'welcome', undefined])
    expect(elsewhere(flavourIn('butter', 'wine')!).map(({ drink }) => drink)).toEqual(['beer', 'cider'])
    // On the beer wheel it is a flavour of cider: nothing to say about beer.
    expect(elsewhere(flavourIn('fresh-apple', 'cider')!).map(({ drink }) => drink)).toEqual(['wine'])
    // A drink that does not have it falls back to the first that does.
    expect(flavourByKey('peat')?.drink).toBe('whisky')
    expect(flavourByKey('hops-and-more', 'wine')).toBeNull()
  })

  it('keep the warnings that matter in cider', () => {
    for (const key of ['overfizzy', 'sticky-sweet', 'farmyard']) expect(flavourIn(key, 'cider')?.trouble?.danger, key).toBe(true)
  })
})

describe('what can hurt somebody is said as a warning', () => {
  const danger = (key: string) => flavourByKey(key)?.trouble

  it('soap: cleaner in the drink', () => {
    expect(danger('soapy')?.danger).toBe(true)
    expect(danger('soapy')?.safe).toMatch(/do not drink it/)
    expect(danger('soapy')?.safe).toMatch(/do not make them vomit/)
    expect(danger('soapy')?.causes[0]).toMatch(/glass/)
  })

  it('bottles that can burst', () => {
    for (const key of ['overfizzy', 'sticky-sweet', 'sour-infection', 'farmyard']) {
      expect(danger(key)?.danger, key).toBe(true)
      expect(danger(key)?.safe, key).toMatch(/burst/)
    }
  })

  it('mould, and wort that never fermented', () => {
    expect(danger('musty')?.danger).toBe(true)
    expect(danger('musty')?.safe).toMatch(/pour it away/)
    expect(danger('sick')?.safe).toMatch(/do not taste it/)
  })
})

describe('search', () => {
  it.each([
    ['butter', 'butter'],
    ['diacetyl', 'butter'],
    ['Diacetyl ', 'butter'],
    ['nail polish', 'nail-polish'],
    ['ethyl acetate', 'nail-polish'],
    ['cardboard', 'cardboard'],
    ['oxidation', 'cardboard'],
    ['soap', 'soapy'],
    ['soapy', 'soapy'],
    ['washing-up liquid', 'soapy'],
    ['band-aid', 'plaster'],
    ['band aid', 'plaster'],
    ['dms', 'sweetcorn'],
    ['corn', 'sweetcorn'],
    ['skunky', 'skunk'],
    ['vomit', 'sick'],
    ['rotten eggs', 'rotten-egg'],
    ['tastes like soap', 'soapy'],
    ['it smells a bit of vinegar', 'vinegar'],
    ['yoghurt', 'tart'],
    ['bottle bomb', 'overfizzy'],
  ])('"%s" finds %s first', (query, key) => {
    expect(keysOf(query)[0]).toBe(key)
  })

  it('finds a flavour by its name and by every other word for it', () => {
    for (const flavour of FLAVOURS) {
      expect(keysOf(flavour.name)[0], flavour.name).toBe(flavour.key)
      for (const synonym of [...flavour.synonyms, ...(flavour.term ? [flavour.term.word] : [])]) {
        expect(keysOf(synonym), `${flavour.key}: ${synonym}`).toContain(flavour.key)
      }
    }
  })

  it.each(WINE_AND_CO)('finds every flavour of %s by its name', (drink) => {
    for (const { key, name } of flavoursOf(drink)) expect(searchFlavours(name, drink)[0]?.flavour.key, name).toBe(key)
  })

  it('looks in the other drinks for what this one does not have', () => {
    expect(searchFlavours('petrol')[0].flavour).toMatchObject({ key: 'petrol', drink: 'wine' })
    expect(searchFlavours('butter', 'wine')[0].flavour).toMatchObject({ key: 'butter', drink: 'wine' })
    const keys = searchFlavours('leather', 'whisky').map((hit) => hit.flavour.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('says which other word matched', () => {
    expect(searchFlavours('diacetyl')[0].via).toMatch(/diacetyl/i)
    expect(searchFlavours('butter')[0].via).toBeNull()
  })

  it('finds nothing for nothing', () => {
    expect(searchFlavours('')).toEqual([])
    expect(searchFlavours('  ?! ')).toEqual([])
    expect(searchFlavours('xyzzy')).toEqual([])
    expect(searchFlavours('it tastes like beer')).toEqual([])
  })

  it('lists a flavour once', () => {
    const keys = keysOf('sour milk and lemon juice')
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe.each(FLAVOUR_DRINKS)('"I can\'t name it" for %s', (drink) => {
  const ends: { path: string[]; keys: readonly string[] }[] = []
  const walk = (question: FinderQuestion, path: string[]) => {
    expect(question.answers.length, path.join(' > ')).toBeGreaterThan(1)
    for (const answer of question.answers) {
      const here = [...path, answer.label]
      if (isQuestion(answer.next)) walk(answer.next, here)
      else ends.push({ path: here, keys: answer.next })
    }
  }
  walk(finderFor(drink), [])

  it.each(ends.map((end) => [end.path.join(' > '), end] as const))('%s', (_label, { path, keys }) => {
    expect(path.length).toBeLessThanOrEqual(4)
    expect(keys.length).toBeGreaterThan(0)
    expect(keys.length).toBeLessThanOrEqual(6)
    expect(new Set(keys).size).toBe(keys.length)
    for (const key of keys) expect(flavourIn(key, drink), key).not.toBeNull()
  })

  it('can reach every fault', () => {
    const reachable = new Set(ends.flatMap((end) => end.keys))
    const missing = flavoursOf(drink).filter((flavour) => flavour.verdict === 'fault' && !reachable.has(flavour.key))
    expect(missing.map((flavour) => flavour.key)).toEqual([])
  })
})

describe('the questions as they are written', () => {
  const all = (question: FinderQuestion): FinderAnswer[] =>
    question.answers.flatMap((answer) => [answer, ...(isQuestion(answer.next) ? all(answer.next) : [])])

  it('name only flavours that some drink has', () => {
    for (const { next } of all(FINDER_CONTENT)) if (!isQuestion(next)) for (const key of next) expect(contract.keys).toContain(key)
  })

  it('ask no question twice with the same answers', () => {
    const labels = all(FINDER_CONTENT).map(({ label }) => label)
    expect(new Set(labels).size).toBe(labels.length)
  })
})

describe('the flavours of a stored tasting', () => {
  it('reads what it can', () => {
    expect(
      readTastedFlavours([{ key: 'soapy', strength: 2 }, { key: 'soapy', strength: 1 }, 3, null, 'biscuit', { key: '' }, { strength: 1 }, { key: 'from-the-future', strength: 9 }])
    ).toEqual([{ key: 'soapy', strength: 2 }, { key: 'biscuit', strength: null }, { key: 'from-the-future', strength: null }])
    for (const value of [null, undefined, 'soapy', {}, 7]) expect(readTastedFlavours(value)).toEqual([])
  })

  it('says how strong one was, when that is known', () => {
    expect(tastedText({ key: 'soapy', strength: 3 })).toBe('Soap (strong)')
    expect(tastedText({ key: 'soapy', strength: null })).toBe('Soap')
  })

  it('names a key it does not know by its words', () => {
    expect(flavourName('soapy')).toBe('Soap')
    expect(flavourName('from-the-future')).toBe('From the future')
    expect(flavourName('--')).toBe('--')
    expect(flavourByKey('from-the-future')).toBeNull()
    expect(flavourByKey(3)).toBeNull()
  })
})

/** What red-green colour blindness makes of a colour (Machado 2009, linear RGB). */
const SEEN = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
} as const

/** How different two colours look, in OKLab times 100. */
function difference(a: string, b: string, seen?: keyof typeof SEEN): number {
  const lab = (hex: string) => {
    const linear = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    const [r, g, bl] = (seen ? SEEN[seen].map((row) => row.reduce((sum, share, i) => sum + share * linear[i], 0)) : linear).map((c) => Math.min(1, Math.max(0, c)))
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl)
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
  }
  const [x, y] = [lab(a), lab(b)]
  return 100 * Math.hypot(...x.map((value, i) => value - y[i]))
}

/** The slivers without a name. The key under the wheel names the sources, the tooltip the rest. */
const UNNAMED: Record<string, string[]> = {
  beer: ['510 all: Bitterness', '510 all: Water', '300 all: Water', '300 faults: Alcohol and solvent'],
  cider: [],
  wine: [],
  whisky: [],
}

describe.each(FLAVOUR_DRINKS)('the wheel of %s', (drink) => {
  const WHEEL_NODES = nodesOf(drink)
  const FLAVOUR_SOURCES = sourcesOf(drink)

  it('writes every name at a readable size, except in a few slivers', () => {
    const missing: string[] = []
    // The width of the drawing at 1280 px and at 390 px.
    for (const [width, compact] of [[510, false], [300, true]] as const) {
      for (const zoom of [null, ...FLAVOUR_SOURCES.map((source) => source.key)]) {
        const angles = anglesFor(zoom, drink)
        const rings = ringsFor(zoom ? 1 : 0, compact)
        for (const node of WHEEL_NODES) {
          const at = angles.get(node.id)!
          const [inner, outer] = rings[node.ring]
          const pixels = fontPixels(node.ring, zoom !== null, compact)
          if (!pixels || at.end - at.start < 0.001 || outer - inner < 2) continue
          expect(pixels).toBeGreaterThanOrEqual(10)
          const size = (pixels * HALF * 2) / width
          if (!labelFor(node.name, at, inner, outer, size, node.short)) missing.push(`${width} ${zoom ?? 'all'}: ${node.name}`)
        }
      }
    }
    expect(missing).toEqual(UNNAMED[drink])
  })

  const ring = (name: string) => WHEEL_NODES.filter((node) => node.ring === name).sort((a, b) => a.start - b.start)

  it.each(['source', 'group', 'flavour'])('the %s ring goes all the way round without gaps', (name) => {
    const nodes = ring(name)
    expect(nodes[0].start).toBe(0)
    expect(nodes[nodes.length - 1].end).toBeCloseTo(1)
    nodes.slice(1).forEach((node, i) => expect(node.start).toBeCloseTo(nodes[i].end))
  })

  it('has every flavour once, and no two segments with one id', () => {
    expect(ring('flavour').map((node) => node.key)).toEqual(flavoursOf(drink).map((flavour) => flavour.key))
    expect(new Set(WHEEL_NODES.map((node) => node.id)).size).toBe(WHEEL_NODES.length)
  })

  it('gives the zoomed source the whole circle and the others nothing', () => {
    const angles = anglesFor('faults', drink)
    expect(angles.get('source:faults')).toEqual({ start: 0, end: 1 })
    for (const node of WHEEL_NODES.filter((other) => other.sourceKey !== 'faults')) {
      const { start, end } = angles.get(node.id)!
      expect(end - start, node.id).toBeCloseTo(0)
    }
    const half = mixAngles(anglesFor(null, drink), angles, 0.5).get('source:faults')!
    expect(half.end - half.start).toBeLessThan(1)
  })

  it.each([false, true])('writes on every segment in a colour that can be read (dark: %s)', (dark) => {
    for (const node of WHEEL_NODES) {
      const fill = segmentFill(node.sourceKey, node.ring, node.groupIndex, dark)
      expect(contrast(fill, inkOn(fill)), `${node.id} ${fill}`).toBeGreaterThanOrEqual(4.5)
      expect(Object.values(INK)).toContain(inkOn(fill))
    }
  })

  it.each([false, true])('writes over a lit and a faded part in one colour that can be read on both (dark: %s)', (dark) => {
    for (const { key } of FLAVOUR_SOURCES) {
      for (const fill of [litFill(key, dark), fadedFill(key, dark)]) expect(contrast(fill, inkOverLit(dark)), `${key} ${fill}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(['light', 'dark'] as const)('has neighbours that everybody can tell apart (%s)', (theme) => {
    const colours = FLAVOUR_SOURCES.map(({ key }) => SOURCE_HUES[key][theme])
    colours.forEach((colour, i) => {
      const next = colours[(i + 1) % colours.length]
      const pair = `${FLAVOUR_SOURCES[i].key}, ${colour} next to ${next}`
      expect(difference(colour, next), pair).toBeGreaterThanOrEqual(15)
      for (const seen of ['protan', 'deutan'] as const) expect(difference(colour, next, seen), `${pair} (${seen})`).toBeGreaterThanOrEqual(8)
    })
  })
})

describe('drawing', () => {
  it('draws a full circle, a segment, and nothing for no angle', () => {
    expect(arcPath({ start: 0, end: 1 }, 50, 100)).toMatch(/^M0 -100A/)
    expect(arcPath({ start: 0, end: 0.25 }, 50, 100)).toBe('M0 -100A100 100 0 0 1 100 0L50 0A50 50 0 0 0 0 -50Z')
    expect(arcPath({ start: 0.5, end: 0.5 }, 50, 100)).toBe('')
  })

  it('writes a name only where it fits', () => {
    expect(splitName('Mango and pineapple', 2)).toEqual(['Mango and', 'pineapple'])
    expect(splitName('Soap, fat and cheese', 3)).toEqual(['Soap,', 'fat and', 'cheese'])
    expect(splitName('Pineapple', 2)).toBeNull()
    expect(textWidth('mm', 10)).toBeGreaterThan(textWidth('ii', 10))

    const leaf = { start: 0.2, end: 0.2116 }
    expect(labelFor('Butter', leaf, 194, 334, 13)?.lines).toEqual(['Butter'])
    // The same segment on a phone, where a letter takes twice as many units.
    expect(labelFor('Butter', leaf, 194, 334, 24)).toBeNull()
    // Upright where there is room, and never upside down on the left.
    expect(labelFor('Malt', { start: 0, end: 0.3 }, 44, 112, 14)?.transform).not.toContain('rotate')
    const left = labelFor('Butter', { start: 0.7, end: 0.7116 }, 194, 334, 13)!.transform
    expect(Math.abs(Number(left.match(/rotate\((.+)\)/)![1]))).toBeLessThanOrEqual(90)
  })

  it('lights a third of a ring for a hint, and all of it for strong', () => {
    expect([0, 1, 2, 3, 4].map((level) => litOuter(100, 400, level))).toEqual([100, 200, 300, 400, 400])
  })
})
