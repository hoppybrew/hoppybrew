/** The requests of "Brew again" (`lib/brewAgain.ts`). They throw what the API said. */
import { requestApiJson } from '@/composables/useApi'
import type { BrewAgain } from '@/lib/brewAgain'
import type { Recipe } from '~/types/recipe'

export function useBrewAgain() {
  const { buildUrl } = useApiConfig()

  const look = (batchId: number | string) =>
    requestApiJson<BrewAgain>(buildUrl(`/batches/${batchId}/brew-again`))

  /** A new recipe: with the batch's amounts, or a copy of its recipe to change. */
  const makeRecipe = (batchId: number | string, body: { amounts: 'brewed' | 'original'; name: string }) =>
    requestApiJson<Recipe>(buildUrl(`/batches/${batchId}/brew-again/recipe`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

  return { look, makeRecipe }
}
