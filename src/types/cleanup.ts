import type { IsoDateString } from './common'

/** Why a file was not deleted. */
export type CleanupReason =
  | 'not-approved'
  | 'is-retained-file'
  | 'outside-folder'
  | 'permission-denied'
  | 'not-found'
  | 'unreadable'
  | 'size-changed'
  | 'content-changed'
  | 'changed-during-check'
  | 'retained-missing'
  | 'retained-unreadable'
  | 'retained-changed'
  /** Both paths lead to one file on disk, so deleting it would lose the only copy. */
  | 'same-file'
  | 'hash-failed'
  | 'set-aside-failed'
  | 'delete-failed'
  /** The file still exists, but under its temporary name. */
  | 'restore-failed'

export type CleanupOutcome =
  | 'deleted'
  /** Verification failed, so the file needs attention and was left alone. */
  | 'skipped'
  /** Verification passed, but the browser could not delete the file. */
  | 'failed'
  /** The cleanup ended before this file's turn. */
  | 'not-processed'
  /** The page closed while the file was being deleted, so its state is unknown. */
  | 'interrupted'

export interface CleanupFileRecord {
  fileId: string
  groupId: string
  /** Position in the approved list. */
  order: number
  name: string
  relativePath: string
  sizeBytes: number
  sha256: string
  retainedPath: string
  outcome: CleanupOutcome
  reason: CleanupReason | null
  /** Name given to the file just before deletion. Set only if it may still be in use. */
  temporaryName: string | null
  finishedAt: IsoDateString | null
}

export interface RetainedFileRecord {
  groupId: string
  fileId: string
  relativePath: string
  sizeBytes: number
  sha256: string
}

export type CleanupSessionStatus =
  | 'running'
  | 'completed'
  | 'cancelled'
  /** Ended early because continuing was not safe or not possible. */
  | 'stopped'
  /** The page was closed or crashed while the cleanup was running. */
  | 'interrupted'

/** The audit record of one cleanup, without its files. */
export interface CleanupSession {
  /** Who ran the cleanup: the stable ID of the account, not its email address. */
  ownerId: string
  sessionId: string
  scanId: string
  rootName: string
  status: CleanupSessionStatus
  stopMessage: string | null
  startedAt: IsoDateString
  finishedAt: IsoDateString | null
  approval: { approvedAt: IsoDateString; fileCount: number; totalBytes: number }
  retainedFiles: readonly RetainedFileRecord[]
}

export interface CleanupTotals {
  approvedFiles: number
  deletedFiles: number
  skippedFiles: number
  failedFiles: number
  notProcessedFiles: number
  interruptedFiles: number
  /** Combined size of the files that were deleted. */
  recoveredBytes: number
}

export interface CleanupReport extends CleanupSession {
  schema: 'cipherspan-cleanup-report'
  schemaVersion: 1
  notice: string
  totals: CleanupTotals
  files: readonly CleanupFileRecord[]
}

export interface CleanupProgress {
  total: number
  /** Files that passed every check. */
  verified: number
  deleted: number
  skipped: number
  failed: number
  currentPath: string | null
  step: 'preparing' | 'verifying' | 'deleting'
  isCancelling: boolean
}
