/**
 * The flavour wheels in every language they were translated to: names are longer
 * than in English, and the segments are not.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { LANGUAGES } from '@/lib/translate'

const codes = LANGUAGES.map((language) => language.code).filter((code) => code !== 'en')

const DRINKS = ['beer', 'cider', 'wine', 'whisky'] as const

/** A few words per language that somebody would type, and what they mean. */
const TYPED: Record<string, Record<string, string>> = {
  sk: { mydlo: 'soapy', náplasť: 'plaster', kartón: 'cardboard', maslové: 'butter', ocot: 'vinegar' },
  cs: { mýdlo: 'soapy', náplast: 'plaster', karton: 'cardboard', máslové: 'butter', letinka: 'skunk' },
}

describe.each(codes)('the flavour wheel in %s', (code) => {
  let lib: typeof import('@/lib/flavours')
  let wheel: typeof import('@/lib/flavours/wheel')

  beforeAll(async () => {
    vi.resetModules()
    const words = JSON.parse(readFileSync(resolve(__dirname, `../../public/locales/${code}.json`), 'utf-8'))
    // The content is read with the language that is set when it loads.
    window.__hoppybrewLanguage = { code, words }
    lib = await import('@/lib/flavours')
    wheel = await import('@/lib/flavours/wheel')
  })

  afterAll(() => {
    delete window.__hoppybrewLanguage
    vi.resetModules()
  })

  it('names every flavour differently', () => {
    const names = new Map(lib.FLAVOUR_DRINKS.flatMap((drink) => lib.flavoursOf(drink).map(({ key, name }) => [key, name] as const)))
    const all = [...names.values()]
    expect(all.filter((name, i) => all.indexOf(name) !== i)).toEqual([])
  })

  it('finds a flavour by the words of that language', () => {
    const found = Object.keys(TYPED[code]).map((word) => [word, lib.searchFlavours(word)[0]?.flavour.key])
    expect(Object.fromEntries(found)).toEqual(TYPED[code])
  })

  it.each(DRINKS)('writes the names of %s in the segments, with a short one where it is needed', (drink) => {
    const missing: string[] = []
    for (const [width, compact] of [[510, false], [300, true]] as const) {
      for (const zoom of [null, ...lib.sourcesOf(drink).map((source) => source.key)]) {
        const angles = wheel.anglesFor(zoom, drink)
        const rings = wheel.ringsFor(zoom ? 1 : 0, compact)
        for (const node of wheel.nodesOf(drink)) {
          const at = angles.get(node.id)!
          const [inner, outer] = rings[node.ring]
          const pixels = wheel.fontPixels(node.ring, zoom !== null, compact)
          if (!pixels || at.end - at.start < 0.001 || outer - inner < 2) continue
          const size = (pixels * wheel.HALF * 2) / width
          if (!wheel.labelFor(node.name, at, inner, outer, size, node.short)) missing.push(`${width} ${zoom ?? 'all'}: ${node.name}`)
        }
      }
    }
    // English leaves four slivers of beer without a name; the tooltip has them all.
    expect(missing.length, missing.join('\n')).toBeLessThanOrEqual(drink === 'beer' ? 4 : 1)
  })
})
