import type { FileHasher } from '@/core/cleanup/cleanup-manager'
import type { CleanupAccess } from '@/core/cleanup/cleanup-types'
import { classifyFileError } from '@/core/file-errors'
import type { ContentFingerprint, DriveCleanupReason, FileNode } from '@/types'

/** Read access only. The Drive cleanup has no way to rename or delete a local file. */
export type LocalMasterFiles = Pick<CleanupAccess, 'isInScannedPlace' | 'open'>

export interface LocalMasterCheck {
  file: FileNode
  sizeBytes: number
  fingerprint: ContentFingerprint
}

/** Makes sure that a copy to keep on this computer is there before its Drive copy goes. */
export interface LocalMasterVerifier {
  /** Reads the complete file, unless it is unchanged since this cleanup read it. */
  verify: (check: LocalMasterCheck, signal: AbortSignal) => Promise<DriveCleanupReason | null>
  /** A quick look right before the request: reading a large file can take minutes. */
  confirm: (check: LocalMasterCheck) => Promise<DriveCleanupReason | null>
  close: () => void
}

export function createLocalMasterVerifier(
  files: LocalMasterFiles | null,
  createHasher: () => FileHasher,
): LocalMasterVerifier {
  /** What was read during this cleanup, by the ID of the file. */
  const verified = new Map<string, File>()
  let hasher: FileHasher | null = null
  let queue: Promise<unknown> = Promise.resolve()

  /** The hasher takes one file at a time, while several groups are cleaned up at once. */
  function hash(file: File) {
    const result = queue.then(() => (hasher ??= createHasher()).hash(file))
    queue = result.catch(() => undefined)
    return result
  }

  async function open(file: FileNode): Promise<File | DriveCleanupReason> {
    if (!files || file.origin.kind !== 'local') return 'master-unreadable'
    try {
      if (!(await files.isInScannedPlace(file))) return 'master-not-found'
      return await files.open(file)
    } catch (error) {
      return classifyFileError(error) === 'not-found' ? 'master-not-found' : 'master-unreadable'
    }
  }

  const isSame = (a: File, b: File | undefined) =>
    b !== undefined && a.size === b.size && a.lastModified === b.lastModified

  return {
    verify: async ({ file, sizeBytes, fingerprint }, signal) => {
      const current = await open(file)
      if (typeof current === 'string') return current
      if (current.size !== sizeBytes) return 'master-changed'
      if (isSame(current, verified.get(file.id))) return null

      let hashes
      try {
        hashes = await untilAborted(hash(current), signal)
      } catch {
        // The caller tells a cancelled check from a failed one by the signal.
        signal.throwIfAborted()
        return 'master-unreadable'
      }
      const isUnchanged =
        hashes[fingerprint.algorithm] === fingerprint.value &&
        // An MD5 that matches is not enough when the SHA-256 from the scan is known.
        hashes.sha256 === file.hashes?.sha256
      if (!isUnchanged) return 'master-changed'
      verified.set(file.id, current)
      return null
    },
    confirm: async ({ file }) => {
      const current = await open(file)
      if (typeof current === 'string') return current
      return isSame(current, verified.get(file.id)) ? null : 'master-changed'
    },
    close: () => hasher?.close(),
  }
}

function untilAborted<T>(task: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Error('Aborted'))
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort, { once: true })
    task.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}
