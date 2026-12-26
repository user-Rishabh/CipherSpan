import type { DriveFile, DriveFolder } from '@/core/drive/drive-types'
import { getExtension } from '@/core/file-names'
import type { DriveSupport, FileNode } from '@/types'

export const DRIVE_SOURCE_ID = 'google-drive'
export const MY_DRIVE = 'My Drive'
export const SHARED_WITH_ME = 'Shared with me'

/**
 * Collects a listing and works out folder paths. The API returns files and
 * folders in no useful order, so paths can only be built once all are known.
 */
export class DriveIndex {
  // Keyed by ID: a listing can repeat an entry if the Drive changes meanwhile.
  readonly #files = new Map<string, DriveFile>()
  readonly #folders = new Map<string, DriveFolder>()

  addFile(file: DriveFile): void {
    this.#files.set(file.id, file)
  }

  addFolder(folder: DriveFolder): void {
    this.#folders.set(folder.id, folder)
  }

  get fileCount(): number {
    return this.#files.size
  }

  countByClass(): Record<DriveSupport, number> {
    const counts = {
      comparable: 0,
      'google-workspace': 0,
      'no-checksum': 0,
      'unsupported-type': 0,
    }
    for (const { support } of this.#files.values()) counts[support] += 1
    return counts
  }

  /** `rootFolderId` is null when it could not be read. Paths then lack their first part. */
  toFileNodes(scanId: string, rootFolderId: string | null): FileNode[] {
    const paths = new Map<string, string>()

    const describeEnd = (id: string | undefined): string => {
      if (id === undefined) return SHARED_WITH_ME
      if (id === rootFolderId) return MY_DRIVE
      // A parent that is neither listed nor the root belongs to someone else.
      return rootFolderId === null ? '' : SHARED_WITH_ME
    }

    const getPath = (startId: string | undefined): string => {
      const chain: DriveFolder[] = []
      const visited = new Set<string>()
      let id = startId
      let base: string | undefined
      while (base === undefined) {
        const known = id === undefined ? undefined : paths.get(id)
        const folder = id === undefined ? undefined : this.#folders.get(id)
        if (known !== undefined) base = known
        else if (!folder || visited.has(folder.id)) base = describeEnd(id)
        else {
          visited.add(folder.id)
          chain.push(folder)
          id = folder.parentIds[0]
        }
      }
      for (const folder of chain.reverse()) {
        base = joinPath(base, folder.name)
        paths.set(folder.id, base)
      }
      return base
    }

    return [...this.#files.values()].map((file) =>
      toFileNode(file, scanId, joinPath(getPath(file.parentIds[0]), file.name)),
    )
  }
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name
}

function toFileNode(file: DriveFile, scanId: string, relativePath: string): FileNode {
  const { md5, sha256 } = file.checksums
  // Google calculates these from the complete stored content.
  const hashes = file.support === 'comparable' && md5 && sha256 ? { md5, sha256 } : null
  return {
    id: `${scanId}:${file.id}`,
    scanId,
    sourceId: DRIVE_SOURCE_ID,
    name: file.name,
    relativePath,
    extension: getExtension(file.name),
    sizeBytes: file.sizeBytes,
    mimeType: file.mimeType,
    createdAt: file.createdAt,
    modifiedAt: file.modifiedAt,
    hashStatus: hashes ? 'hashed' : 'pending',
    hashes,
    hashFailure: null,
    origin: {
      kind: 'google-drive',
      driveFileId: file.id,
      webViewLink: file.webViewLink,
      thumbnailLink: file.thumbnailLink,
      parentIds: file.parentIds,
      checksums: file.checksums,
      support: file.support,
      ownedByMe: file.ownedByMe,
    },
  }
}
