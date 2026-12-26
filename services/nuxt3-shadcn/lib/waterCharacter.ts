/**
 * What a water does to the beer: the sentence under the picker on the planning
 * page, and the groups of the Water Profiles page (#209).
 */
import { tx } from '@/lib/translate'

/** Decimals arrive from the API as text ("50.00"). */
export interface WaterIons {
  calcium?: number | string | null
  sulfate?: number | string | null
  chloride?: number | string | null
  bicarbonate?: number | string | null
}

const ions = (water: WaterIons) => ({
  ca: Number(water.calcium) || 0,
  so4: Number(water.sulfate) || 0,
  cl: Number(water.chloride) || 0,
  hco3: Number(water.bicarbonate) || 0,
})

/** Sulfate to chloride: where a water turns crisp, and where it turns round. */
const CRISP_FROM = 1.5
const ROUND_TO = 0.6

export type WaterCharacter = 'soft' | 'crisp' | 'balanced' | 'round' | 'dark'

export function waterCharacter(water: WaterIons): WaterCharacter {
  const { ca, so4, cl, hco3 } = ions(water)
  if (hco3 >= 200) return 'dark'
  if (ca < 40 && so4 < 50 && cl < 50) return 'soft'
  // Too little of either to taste, whatever the ratio says.
  if (so4 < 20 && cl < 20) return 'balanced'
  if (so4 >= cl * CRISP_FROM) return 'crisp'
  return so4 <= cl * ROUND_TO ? 'round' : 'balanced'
}

/** Its character and the styles it suits, in a sentence or two. */
export function waterProfileDescription(p: WaterIons | null): string {
  if (!p) return ''
  const { ca, so4, cl, hco3 } = ions(p)

  if (ca < 10 && so4 < 10 && cl < 10) {
    return tx('Near-zero mineral content (RO/distilled) — a clean blank canvas to build any target profile from. Best used as the source you add brewing salts to.')
  }

  const parts: string[] = []
  if (cl > 0) {
    const ratio = so4 / cl
    if (ratio >= CRISP_FROM) {
      parts.push(
        tx('Sulfate-forward (SO₄:Cl ≈ {0}): accentuates hop bitterness and a crisp, dry finish — suits IPAs, pale ales and bitters.', [ratio.toFixed(1)])
      )
    } else if (ratio <= ROUND_TO) {
      parts.push(
        tx('Chloride-forward (SO₄:Cl ≈ {0}): rounder, fuller, maltier mouthfeel — suits NEIPAs, stouts and malty lagers.', [ratio.toFixed(1)])
      )
    } else {
      parts.push(
        tx('Balanced sulfate-to-chloride (≈ {0}): even malt/hop expression — suits amber and balanced ales.', [ratio.toFixed(1)])
      )
    }
  } else if (so4 > 0) {
    parts.push(tx('Sulfate-forward, emphasising hop character.'))
  }

  if (hco3 >= 100) {
    parts.push(
      tx('High alkalinity buffers dark, roasty malts — good for stouts and porters.')
    )
  } else if (hco3 <= 25 && ca < 50) {
    parts.push(tx('Soft, low-alkalinity water — flatters delicate pale lagers and pilsners.'))
  }
  return parts.join(' ')
}
