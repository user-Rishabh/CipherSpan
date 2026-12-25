import type { DriveClient } from '@/adapters/google-drive/drive-client'
import type { GoogleAccount } from '@/adapters/google-drive/google-auth'
import { FILE_FIELDS, readDriveEntry } from '@/adapters/google-drive/drive-metadata'
import {
  DriveError,
  type DriveEntry,
  type DriveRequestOptions,
  type DriveSource,
} from '@/core/drive/drive-types'

/** The most the API allows for one request. */
const PAGE_SIZE = '1000'

export function createDriveSource(client: Pick<DriveClient, 'get'>): DriveSource {
  return {
    getRootFolderId: async (options) => {
      const { id } = asFields(await client.get('files/root', { fields: 'id' }, options))
      if (typeof id !== 'string') throw new DriveError('unexpected')
      return id
    },
    listPages: (options) => listPages(client, options),
  }
}

/** Follows the page tokens of the listing until there are no more. */
async function* listPages(
  client: Pick<DriveClient, 'get'>,
  options: DriveRequestOptions,
): AsyncGenerator<readonly DriveEntry[], void, undefined> {
  const seenTokens = new Set<string>()
  let pageToken: string | null = null

  do {
    const body = asFields(
      await client.get(
        'files',
        {
          q: 'trashed = false',
          spaces: 'drive',
          pageSize: PAGE_SIZE,
          fields: `nextPageToken,files(${FILE_FIELDS})`,
          ...(pageToken && { pageToken }),
        },
        options,
      ),
    )
    // A missing list means a broken answer, not an empty Drive.
    if (!Array.isArray(body.files)) throw new DriveError('unexpected')
    yield body.files.map(readDriveEntry)

    const next: string | null =
      typeof body.nextPageToken === 'string' && body.nextPageToken ? body.nextPageToken : null
    // A repeated token would keep the scan running for ever.
    if (next !== null && seenTokens.has(next)) throw new DriveError('unexpected')
    if (next !== null) seenTokens.add(next)
    pageToken = next
  } while (pageToken !== null)
}

/**
 * Who the token belongs to, as Google says. The permission ID stays the same for an account,
 * while its email address can change.
 */
export async function loadAccount(client: Pick<DriveClient, 'get'>): Promise<GoogleAccount | null> {
  const { user } = asFields(
    await client.get('about', { fields: 'user(permissionId,emailAddress)' }),
  )
  const { permissionId, emailAddress } = asFields(user)
  if (typeof permissionId !== 'string' || permissionId === '') return null
  return { id: permissionId, email: typeof emailAddress === 'string' ? emailAddress : null }
}

function asFields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}
