/** "Brew again" in words: what was changed, and what the new recipe is called. */
import { afterEach, describe, expect, it } from 'vitest'
import { changeName, changeText, freeName, recipeNameFor, type BrewAgain, type BrewedChange, type IngredientSide } from '@/lib/brewAgain'
import { setLanguage } from '@/lib/translate'

const side = (more: Partial<IngredientSide>): IngredientSide => ({
  amount: null, unit: null, display: null, use: null, time: null, alpha: null, ...more,
})
const change = (kind: BrewedChange['kind'], planned: IngredientSide | null, brewed: IngredientSide | null): BrewedChange => ({
  kind, name: 'Thing', planned, brewed,
})
const hop = (more: Partial<IngredientSide> = {}) => side({ amount: 60, unit: 'g', use: 'Dry Hop', time: 4320, alpha: 13, ...more })
const info = (more: Partial<BrewAgain> = {}) => ({ batch_id: 4, batch_number: 12, recipe_name: 'House Pale', recipes_made: [], ...more }) as BrewAgain

afterEach(() => setLanguage('en'))

describe('a line that changed', () => {
  it('says the amounts, or that it was added or left out', () => {
    const kilos = (amount: number) => side({ amount, unit: 'kg' })
    expect(changeText(change('fermentable', kilos(4.5), kilos(4.8)))).toEqual({ before: '4.5 kg', after: '4.8 kg' })
    expect(changeText(change('fermentable', kilos(0.25), null))).toEqual({ before: '0.25 kg', after: 'left out' })
    expect(changeText(change('misc', null, side({ amount: 2.5, unit: 'g' })))).toEqual({ before: '', after: '2.5 g, added' })
    expect(changeText(change('misc', null, side({ amount: 2, display: '2 tsp' }))).after).toBe('2 tsp, added')
    expect(changeText(change('yeast', side({ amount: 1, unit: 'pkg' }), side({ amount: 2, unit: 'pkg' })))).toEqual({ before: '1 pack', after: '2 packs' })
  })

  it('says only what is different', () => {
    expect(changeText(change('hop', hop(), hop({ time: 7200 })))).toEqual({ before: '3 days', after: '5 days' })
    expect(changeText(change('hop', hop({ use: 'Boil', time: 10 }), hop({ use: 'Boil', time: 5, amount: 30 })))).toEqual({ before: '60 g, 10 min', after: '30 g, 5 min' })
    expect(changeText(change('hop', hop(), hop({ alpha: 11.5 })))).toEqual({ before: '13 % α', after: '11.5 % α' })
  })

  it('leaves out what one side does not say', () => {
    expect(changeText(change('hop', hop(), hop({ amount: 90, time: null, alpha: null, use: null })))).toEqual({ before: '60 g', after: '90 g' })
  })

  it('shows the amount when the difference is too small to see', () => {
    expect(changeText(change('hop', hop({ amount: 60 }), hop({ amount: 60.2 })))).toEqual({ before: '60 g', after: '60 g' })
  })

  it('tells two additions of one hop apart', () => {
    expect(changeName(change('hop', hop(), null))).toBe('Thing, Dry Hop')
    expect(changeName(change('misc', null, side({ use: 'Boil' })))).toBe('Thing')
  })

  it('writes numbers as the language does', () => {
    setLanguage('sk')
    expect(changeText(change('misc', null, side({ amount: 2.5, unit: 'g' }))).after).toContain('2,5 g')
  })
})

describe('the name of the new recipe', () => {
  it('says which batch, or that it is a version', () => {
    expect(recipeNameFor(info(), 'brewed')).toBe('House Pale, batch 12')
    expect(recipeNameFor(info(), 'original')).toBe('House Pale, my version')
    expect(recipeNameFor(info({ batch_number: null }), 'brewed')).toBe('House Pale, batch 4')
  })
  it('is another one the next time', () => {
    expect(recipeNameFor(info({ recipes_made: ['House Pale, batch 12'] }), 'brewed')).toBe('House Pale, batch 12 (2)')
    expect(freeName('A', ['A', 'A (2)'])).toBe('A (3)')
  })
})
