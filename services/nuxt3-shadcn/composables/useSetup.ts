/** The welcome page of a new install (`api/endpoints/setup.py`). */
import { requestApiJson, sendApiRequest } from '@/composables/useApi'

export interface SetupState {
  /** A new install, waiting for its first account. */
  open: boolean
  /** From here it takes the code from the computer HoppyBrew runs on. */
  code: boolean
}

export function useSetup() {
  const { buildUrl } = useApiConfig()
  const post = (path: string, body: unknown) =>
    sendApiRequest(buildUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

  return {
    getState: () => requestApiJson<SetupState>(buildUrl('/setup')),
    /** Makes the administrator and signs this browser in. */
    start: (account: { username: string; password: string; demo: boolean; code: string | null }) =>
      post('/setup/account', account),
    /** Lets this browser restore a backup, before there is an account. */
    allowRestore: (code: string | null) => post('/setup/restore', { code }),
    addDemo: () => post('/demo', {}),
    removeDemo: () => sendApiRequest(buildUrl('/demo'), { method: 'DELETE' }),
  }
}
