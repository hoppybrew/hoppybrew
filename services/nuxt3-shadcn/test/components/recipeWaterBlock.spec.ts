/** The recipe page's water (#208): the rows as the API sends them. */
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'

import WaterBlock from '@/components/recipe/WaterBlock.vue'
import type { WaterProfile } from '@/types/recipe'

it('reads decimals sent as text, says which water is which, and shows a zero', () => {
  const rows = [
    { name: 'Tap', profile_type: 'source', calcium: '18.00', magnesium: '0.00', ph: '8.00' },
    { name: 'Pale', profile_type: 'target', calcium: '100.00', magnesium: '15.00', sulfate: '250.00', chloride: '50.00', ph: null },
  ] as unknown as WaterProfile[]
  const [tap, pale] = mount(WaterBlock, { props: { water: rows } }).findAll('.bg-water\\/10').map((card) => card.text())
  expect(tap).toContain('Source water')
  expect(tap).toContain('18 ppm')
  expect(tap).toContain('0 ppm')
  expect(tap).toContain('8.00')
  expect(tap).not.toContain('Sodium')
  expect(pale).toContain('Target water')
  expect(pale).toContain('5.0:1')
  expect(pale).not.toContain('pH')
})
