import { classifyFileError } from '@/core/file-errors'
import type { ContentHashes, FileNode } from '@/types'

export interface SimilarFileAccess {
  getSupport: () => { supported: boolean }
  requestAccess: () => Promise<boolean>
  isInScannedPlace: (file: FileNode) => Promise<boolean>
  isSameEntry: (first: FileNode, second: FileNode) => Promise<boolean>
  open: (file: FileNode) => Promise<File>
  setAside: (file: FileNode, temporaryName: string) => Promise<void>
  restore: (file: FileNode) => Promise<void>
  remove: (file: FileNode) => Promise<void>
}

export type DeleteSimilarOutcome =
  | { status: 'deleted'; fileId: string }
  | {
      status: 'rejected'
      reason:
        | 'same-file'
        | 'unsupported'
        | 'permission-denied'
        | 'outside-folder'
        | 'changed'
        | 'unreadable'
        | 'delete-failed'
    }

export interface DeleteSimilarOptions {
  file: FileNode
  other: FileNode
  access: SimilarFileAccess
  hashFile: (file: File) => Promise<Pick<ContentHashes, 'sha256'>>
}

/**
 * Safely deletes a single user-selected local file from a similar-image pair after explicit
 * confirmation. Revalidates folder containment, identity, size, and SHA-256 before removal.
 */
export async function deleteSimilarFile({
  file,
  other,
  access,
  hashFile,
}: DeleteSimilarOptions): Promise<DeleteSimilarOutcome> {
  if (file.id === other.id || file.relativePath === other.relativePath) {
    return { status: 'rejected', reason: 'same-file' }
  }
  if (file.origin.kind !== 'local' || !access.getSupport().supported) {
    return { status: 'rejected', reason: 'unsupported' }
  }
  if (!(await access.requestAccess().catch(() => false))) {
    return { status: 'rejected', reason: 'permission-denied' }
  }
  if (!(await access.isInScannedPlace(file).catch(() => false))) {
    return { status: 'rejected', reason: 'outside-folder' }
  }
  if (await access.isSameEntry(file, other).catch(() => true)) {
    return { status: 'rejected', reason: 'same-file' }
  }

  let current: File
  try {
    current = await access.open(file)
  } catch {
    return { status: 'rejected', reason: 'unreadable' }
  }

  if (file.sizeBytes !== null && current.size !== file.sizeBytes) {
    return { status: 'rejected', reason: 'changed' }
  }
  if (file.hashes?.sha256) {
    try {
      const { sha256 } = await hashFile(current)
      if (sha256 !== file.hashes.sha256) {
        return { status: 'rejected', reason: 'changed' }
      }
    } catch {
      return { status: 'rejected', reason: 'unreadable' }
    }
  }

  const temporaryName = `cipherspan-${crypto.randomUUID().slice(0, 8)}-${file.name}`
  try {
    await access.setAside(file, temporaryName)
  } catch {
    return { status: 'rejected', reason: 'delete-failed' }
  }

  const restore = async (
    reason: Extract<DeleteSimilarOutcome, { status: 'rejected' }>['reason'],
  ): Promise<DeleteSimilarOutcome> => {
    try {
      await access.restore(file)
    } catch {
      return { status: 'rejected', reason: 'delete-failed' }
    }
    return { status: 'rejected', reason }
  }

  // Ensure the other similar image wasn't a hardlink/junction to the moved file.
  const otherStillThere = await access.open(other).then(
    () => true,
    () => false,
  )
  if (!otherStillThere) return restore('same-file')

  try {
    await access.remove(file)
  } catch {
    return restore('delete-failed')
  }

  const isGone = await access.open(file).then(
    () => false,
    (error: unknown) => classifyFileError(error) === 'not-found',
  )
  if (!isGone) return restore('delete-failed')

  return { status: 'deleted', fileId: file.id }
}
