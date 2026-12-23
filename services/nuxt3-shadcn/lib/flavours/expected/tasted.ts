/**
 * The flavours somebody tasted, and how they compare with the expected ones.
 *
 * `tastedFlavours` is the only place that knows how a tasting is stored.
 * When a batch gets several dated tastings with a strength for each flavour,
 * this function changes and nothing else: every component takes
 * `TastedFlavour[]`.
 */
import { storedFlavourKeys } from '../index'
import type { ExpectedFlavour, FlavourStrength } from './types'

export interface TastedFlavour {
  /** A key of the wheel, or one from a newer HoppyBrew. */
  key: string
  /** How strong it was, when the tasting says so. */
  strength?: FlavourStrength | null
}

/** What was tasted in this batch; none is an empty list. */
export const tastedFlavours = (batch: { taste_flavours?: unknown } | null | undefined): TastedFlavour[] =>
  storedFlavourKeys(batch?.taste_flavours).map((key) => ({ key }))

export interface TasteComparison {
  /** Expected, and tasted. */
  found: ExpectedFlavour[]
  /** Expected, not tasted. */
  missed: ExpectedFlavour[]
  /** Tasted, not expected. */
  surprises: TastedFlavour[]
}

/**
 * `fresh` is what was expected on the day it was packaged. A tasting without
 * a date may be from any day since, so a flavour that has faded by now still
 * counts as found.
 */
export function compareTasting(expected: readonly ExpectedFlavour[], tasted: readonly TastedFlavour[], fresh: readonly ExpectedFlavour[] = []): TasteComparison {
  const keys = new Set(tasted.map(({ key }) => key))
  const now = new Set(expected.map(({ key }) => key))
  const faded = fresh.filter(({ key }) => keys.has(key) && !now.has(key))
  const wanted = new Set([...now, ...faded.map(({ key }) => key)])
  return {
    found: [...expected.filter(({ key }) => keys.has(key)), ...faded],
    missed: expected.filter(({ key }) => !keys.has(key)),
    surprises: tasted.filter(({ key }) => !wanted.has(key)),
  }
}
