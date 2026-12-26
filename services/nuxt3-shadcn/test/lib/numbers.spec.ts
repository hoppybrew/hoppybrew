import { afterEach, describe, expect, it } from 'vitest'
import { shownNumber } from '@/lib/numbers'
import { setLanguage } from '@/lib/translate'
import { formatStockQuantity } from '@/composables/inventoryManage'
import { formatSupplierStat } from '@/composables/supplierPage'
import { formatQuantity } from '@/composables/useRecipeScaling'

/** Intl puts a no-break space between thousands. */
const plain = (text: string) => text.replace(/\s/g, ' ')

afterEach(() => setLanguage('en'))

describe('shownNumber', () => {
  it('writes a number as the chosen language does', () => {
    expect(shownNumber(16.6666, { atMost: 2, english: 'en-GB' })).toBe('16.67')
    expect(shownNumber(1.05, { exactly: 3 })).toBe('1.050')
    for (const language of ['sk', 'cs'] as const) {
      setLanguage(language)
      expect(shownNumber(16.6666, { atMost: 2, english: 'en-GB' })).toBe('16,67')
      expect(shownNumber(1.05, { exactly: 3 })).toBe('1,050')
      expect(plain(shownNumber(20000))).toBe('20 000')
      expect(plain(shownNumber(1234.5, { exactly: 1 }))).toBe('1234,5')
    }
  })

  it('is what stock, suppliers and the scaling of a recipe show', () => {
    setLanguage('sk')
    expect(formatStockQuantity(2.25, 'kg')).toBe('2,25 kg')
    expect(plain(formatSupplierStat(41000))).toBe('41 000')
    expect(formatQuantity(3.456, 'g')).toBe('3,46 g')
  })
})
