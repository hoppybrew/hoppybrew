/**
 * A number for the screen, written as the chosen language writes it: 1.5 is
 * "1,5" in Slovak and Czech. English keeps what each caller had: a fixed
 * locale, or the browser's own.
 */
import { uiLocale } from './translate'

export interface NumberLook {
  /** No more decimals than this. */
  atMost?: number
  /** Always this many decimals, and no thousands separator: a measurement. */
  exactly?: number
  /** The locale while the app is in English; the browser's when left out. */
  english?: string
}

export function shownNumber(value: number, { atMost, exactly, english }: NumberLook = {}): string {
  if (exactly !== undefined) {
    return new Intl.NumberFormat(uiLocale(english ?? 'en-GB'), {
      minimumFractionDigits: exactly,
      maximumFractionDigits: exactly,
      useGrouping: false,
    }).format(value)
  }
  return new Intl.NumberFormat(
    uiLocale(english),
    atMost === undefined ? {} : { maximumFractionDigits: atMost }
  ).format(value)
}
