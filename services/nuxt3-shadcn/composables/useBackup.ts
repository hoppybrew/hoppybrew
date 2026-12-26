/** Backup and restore: `api/endpoints/backup.py`, docs/backup.md. */
import { ApiError, requestApiJson, sendApiRequest } from '@/composables/useApi'

export interface BackupStatus {
  /** False on SQLite: there the database is one file to copy. */
  supported: boolean
  last_backup_at: string | null
  size: number
  product_pictures_size: number
  undo: { backup_from: string; until: string } | null
}

export type BackupCount = 'recipes' | 'batches' | 'readings' | 'orders' | 'tastings'

export interface BackupContents {
  created_at: string
  app_version: string
  product_pictures: boolean
  contents: Record<string, number>
  now: Record<string, number>
  admins: string[]
  you_stay: boolean
}

/** One request's share of the file: under what common proxies let through. */
export const PIECE = 4 * 1024 * 1024
const TRIES = 4

/** Refused for a full disk only: the server still has the file, and can look again (#170). */
export const canLookAgain = (error: unknown) => error instanceof ApiError && error.status === 507

export function useBackup() {
  const { buildUrl } = useApiConfig()
  const json = (body: unknown): RequestInit => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const uploadUrl = (id: string) => buildUrl(`/backup/uploads/${id}`)

  return {
    getStatus: () => requestApiJson<BackupStatus>(buildUrl('/backup')),

    /** Makes the backup; the answer is the address to download it from. */
    async create(productPictures: boolean): Promise<string> {
      const ready = await requestApiJson<{ id: string }>(
        buildUrl('/backup'),
        json({ product_pictures: productPictures })
      )
      return buildUrl(`/backup/files/${ready.id}`)
    },

    /**
     * Sends a file in pieces and returns the upload's id. A piece that got lost
     * is sent again, from where the server says it is.
     */
    async upload(file: Blob, progress: (share: number) => void): Promise<string> {
      type State = { id: string; received: number }
      let state = await requestApiJson<State>(buildUrl('/backup/uploads'), json({ size: file.size }))
      let failed = 0
      while (state.received < file.size) {
        progress(state.received / file.size)
        const offset = state.received
        try {
          state = await requestApiJson<State>(`${uploadUrl(state.id)}?offset=${offset}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: file.slice(offset, offset + PIECE),
          })
          failed = 0
        } catch (error) {
          // The server's own "no" stays a no; a lost connection may come back.
          const refused = error instanceof ApiError && error.status < 500
          if (refused || ++failed === TRIES) throw error
          await new Promise((resolve) => setTimeout(resolve, 1000 * failed))
        }
      }
      progress(1)
      return state.id
    },

    look: (id: string) => requestApiJson<BackupContents>(uploadUrl(id)),
    drop: (id: string) => sendApiRequest(uploadUrl(id), { method: 'DELETE' }),
    restore: (id: string) =>
      requestApiJson<{ you_stay: boolean }>(`${uploadUrl(id)}/restore`, { method: 'POST' }),
    undo: () => requestApiJson<{ you_stay: boolean }>(buildUrl('/backup/undo'), { method: 'POST' }),
  }
}
