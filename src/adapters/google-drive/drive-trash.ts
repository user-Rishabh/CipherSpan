import {
  API_URL,
  sendDriveRequest,
  type DriveClient,
  type DriveTokens,
} from '@/adapters/google-drive/drive-client'
import { readDriveSnapshot, SNAPSHOT_FIELDS } from '@/adapters/google-drive/drive-metadata'
import type { DriveTrashAccess } from '@/core/drive-cleanup/drive-cleanup-types'
import { DriveError } from '@/core/drive/drive-types'

const FILE_ID_PATTERN = /^[\w-]+$/

/**
 * The only code that changes anything in Google Drive. It can do one thing: move
 * one file to the trash. There is no permanent deletion and no other change.
 */
export function createDriveTrash(
  /** Has to use the same tokens. */
  client: Pick<DriveClient, 'get'>,
  tokens: DriveTokens,
  fetcher: typeof fetch = (...args) => fetch(...args),
): DriveTrashAccess {
  return {
    read: async (fileId, options) => {
      const body = await client.get(
        `files/${checkId(fileId)}`,
        // Lets a file that was moved to a shared drive be recognized as such.
        { fields: SNAPSHOT_FIELDS, supportsAllDrives: 'true' },
        options,
      )
      const snapshot = readDriveSnapshot(body, fileId)
      if (!snapshot) throw new DriveError('unexpected')
      return snapshot
    },

    // Sent once. `supportsAllDrives` is left out, so Google refuses files in shared drives.
    moveToTrash: async (fileId) => {
      const result = await sendDriveRequest(
        fetcher,
        tokens,
        `${API_URL}files/${checkId(fileId)}?fields=id,trashed`,
        { method: 'PATCH', body: JSON.stringify({ trashed: true }) },
      )
      if (!('body' in result)) throw new DriveError(result.kind)
      const { id, trashed } = (result.body ?? {}) as { id?: unknown; trashed?: unknown }
      if (id !== fileId || trashed !== true) throw new DriveError('unexpected')
    },
  }
}

/** An unusual ID could otherwise turn into another API address. */
function checkId(fileId: string): string {
  if (!FILE_ID_PATTERN.test(fileId) || fileId === 'root') throw new DriveError('unexpected')
  return fileId
}
