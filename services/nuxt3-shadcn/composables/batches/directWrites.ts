/**
 * The batch writes that bypass `useApi` and the shared batch cache: the
 * new-batch form and the brew day's saved state.
 *
 * Internal to `composables/useBatches`, which is the public face of these
 * modules and re-exports what callers use. This folder is not auto-imported
 * by Nuxt (only the top level of `composables/` is).
 */

import { requestApiJson, sendApiRequest } from '@/composables/useApi'

export function batchDirectWrites(buildUrl: (path: string) => string) {
  /**
   * Create a batch from the new-batch form. Resolves the new batch.
   *
   * Plain `fetch` with only a Content-Type, as `pages/batches/newBatch.vue`
   * sent it (#5): no toast and no shared-cache update, unlike `create`, and
   * not `$fetch`. Rejects with an `ApiError` on a non-2xx
   * answer and with fetch's own error when there is no answer.
   */
  const createBatchFromForm = (batch: Record<string, unknown>) =>
    requestApiJson<{ id: string | number }>(buildUrl('/batches'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(batch),
    })

  /**
   * Save the brew day screen's state on the batch (`brew_day_state`), without
   * touching the shared batch cache: the brew day saves on every change, and
   * refetching the batch each time made the page look as if it reloaded.
   *
   * Moved out of `BrewDayWorkflow.vue` (#5) with the request unchanged.
   * Rejects with an `ApiError` (see `useApi.ts`) on a non-2xx answer and with
   * fetch's own error when there is no answer; the answer's body is not read.
   */
  const saveBrewDayState = async (
    batchId: number | string,
    brewDayState: unknown
  ) => {
    await sendApiRequest(buildUrl(`/batches/${batchId}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ brew_day_state: brewDayState }),
    })
  }

  return { createBatchFromForm, saveBrewDayState }
}
