/**
 * The groups and rows of the three profile lists (#209): what `ProfileKindList`
 * shows for the profiles a page has fetched and filtered.
 */
import type { ProfileRow } from '@/components/profiles/ProfileKindList.vue'
import type { ProfileStep } from '@/composables/profileTemperatureChart'
import type { FermentationProfile } from '@/composables/useFermentationProfiles'
import type { WaterProfileRow } from '@/composables/waterProfilePage'
import { formatPressure, type PressureUnit } from '@/lib/pressure'
import {
  curveLength, FERMENTATION_KINDS, fermentationCurve, fermentationKind, fermentationKindText, groupByKind, MASH_KINDS,
  mashCurve, mashExtras, mashKind, mashKindText, type MashStepLike, sameCurves, sameCurveText, temperatureTrail,
  WATER_KINDS, waterKind, waterKindText,
} from '@/lib/profileKinds'
import { plural } from '@/lib/plural'
import { tx } from '@/lib/translate'

export interface MashProfileListed {
  id: string | number
  name: string
  notes?: string | null
  steps?: MashStepLike[]
}

/** The scales a page's curves share: one for warmth, one for time per kind. */
export function curveScales(groups: { kind: string; curves: ProfileStep[][] }[]) {
  const warmth = groups.flatMap((g) => g.curves).flat().map((s) => s.temperature)
  return {
    low: Math.min(...warmth, 0),
    high: Math.max(...warmth, 1),
    spans: Object.fromEntries(groups.map((g) => [g.kind, Math.max(...g.curves.map(curveLength), 0)])),
  }
}

/** What each of a group's curves is (nearly) the same as, in words. */
function sameAs(profiles: { name: string }[], curves: ProfileStep[][], degrees: number, time: number) {
  const same = sameCurves(curves, degrees, time)
  return profiles.map((_, i) => {
    const found = same.get(i)
    return found && sameCurveText(profiles[found.index].name, found.exact)
  })
}

export function fermentationList(profiles: readonly FermentationProfile[], pressureFirst: PressureUnit = 'psi') {
  const groups = groupByKind(profiles, FERMENTATION_KINDS, (p) => fermentationKind(p.steps, p.is_pressurized)).map(({ kind, items }) => {
    const curves = items.map((p) => fermentationCurve(p.steps))
    // A pressure plan with other pressures is another plan.
    const same = kind === 'pressure' ? [] : sameAs(items, curves, 1, 2)
    const rows = items.map((profile, i): ProfileRow<FermentationProfile> => {
      const pressures = (profile.steps ?? []).map((s) => Number(s.pressure_psi) || 0)
      const highest = profile.is_pressurized ? Math.max(0, ...pressures) : 0
      return {
        profile,
        figures: curves[i].length
          ? [temperatureTrail(curves[i]), plural(curveLength(curves[i]), 'day'), highest ? tx('up to {0}', [formatPressure(highest, pressureFirst)]) : '']
              .filter(Boolean).join(' · ')
          : tx('No steps'),
        badges: profile.is_template ? [tx('Template')] : [],
        same: same[i],
        description: profile.description,
      }
    })
    return { kind, ...fermentationKindText(kind), rows, curves }
  })
  return { groups, ...curveScales(groups) }
}

export function mashList(profiles: readonly MashProfileListed[]) {
  const groups = groupByKind(profiles, MASH_KINDS, (p) => mashKind(p.steps)).map(({ kind, items }) => {
    const curves = items.map((p) => mashCurve(p.steps))
    const same = sameAs(items, curves, 1, 5)
    const rows = items.map((profile, i): ProfileRow<MashProfileListed> => ({
      profile,
      figures: curves[i].length ? `${temperatureTrail(curves[i])} · ${curveLength(curves[i])} min` : tx('No steps'),
      badges: mashExtras(profile.steps),
      same: same[i],
      description: profile.notes,
    }))
    return { kind, ...mashKindText(kind), rows, curves }
  })
  const scales = curveScales(groups)
  // A mash lives between 40 and 80 °C: from zero, every curve would be flat.
  const coldest = Math.min(45, ...groups.flatMap((g) => g.curves).flat().map((s) => s.temperature))
  return { groups, ...scales, low: coldest }
}

export function waterList(profiles: readonly WaterProfileRow[]) {
  const groups = groupByKind(profiles, WATER_KINDS, waterKind).map(({ kind, items }) => ({
    kind,
    ...waterKindText(kind),
    rows: items.map((profile): ProfileRow<WaterProfileRow> => ({
      profile,
      figures: tx('Sulfate {0} · Chloride {1} · Calcium {2} · Bicarbonate {3} ppm', [
        Number(profile.sulfate), Number(profile.chloride), Number(profile.calcium), Number(profile.bicarbonate),
      ]),
      badges: [profile.profile_type === 'source' ? tx('Source water') : tx('Target water'), ...(profile.is_default ? [tx('Default')] : [])],
      locked: profile.is_default,
    })),
  }))
  const max = Math.max(1, ...profiles.flatMap((p) => [Number(p.sulfate) || 0, Number(p.chloride) || 0]))
  return { groups, max }
}
