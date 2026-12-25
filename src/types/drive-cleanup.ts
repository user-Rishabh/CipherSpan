import type { IsoDateString } from './common'
import type { FileSourceKind } from './file-source'
import type { ContentFingerprint } from './hashing'

/** Why a Drive file was not moved to the trash. */
export type DriveCleanupReason =
  | 'not-approved'
  | 'is-master'
  | 'already-trashed'
  | 'not-found'
  | 'type-changed'
  | 'size-changed'
  | 'checksum-changed'
  /** Google no longer reports a checksum of the recorded algorithm. */
  | 'checksum-missing'
  | 'not-owner'
  | 'shared-drive'
  | 'cannot-trash'
  | 'master-not-found'
  | 'master-trashed'
  | 'master-changed'
  | 'master-unverifiable'
  /** The copy to keep is on this computer and could not be read. */
  | 'master-unreadable'
  | 'sign-in-expired'
  | 'permission-denied'
  | 'api-disabled'
  | 'rate-limited'
  | 'network'
  | 'server'
  | 'unexpected'

export type DriveCleanupOutcome =
  /** Google confirmed that the file is in the trash. It is not permanently deleted. */
  | 'trashed'
  /** A check failed, so the file needs attention and was left alone. */
  | 'skipped'
  /** The file is still in place, because a request failed. */
  | 'failed'
  /** The request was sent, but its result could not be confirmed. */
  | 'unknown'
  | 'not-processed'

export interface DriveCleanupFileRecord {
  /** Drive file ID, which every request uses. */
  fileId: string
  /** ID of the file within its scan. */
  scanFileId: string
  groupId: string
  /** Position in the approved list. */
  order: number
  name: string
  relativePath: string
  sizeBytes: number
  fingerprint: ContentFingerprint
  /** Drive file ID, or the scan's own ID for a copy on this computer. */
  masterFileId: string
  /** Missing in records from before copies on this computer could be kept. */
  masterSource?: FileSourceKind
  masterPath: string
  outcome: DriveCleanupOutcome
  reason: DriveCleanupReason | null
  /** How many times Google was asked to move the file to the trash. */
  attempts: number
  finishedAt: IsoDateString | null
}

export interface DriveMasterRecord {
  groupId: string
  /** Drive file ID, or the scan's own ID for a copy on this computer. */
  fileId: string
  source?: FileSourceKind
  name: string
  relativePath: string
  sizeBytes: number
  fingerprint: ContentFingerprint
}

export type DriveCleanupStatus = 'running' | 'completed' | 'cancelled' | 'stopped' | 'interrupted'

/** The audit record of one Drive cleanup, without its files. */
export interface DriveCleanupSession {
  /** Who ran the cleanup: the stable ID of the account, not its email address. */
  ownerId: string
  sessionId: string
  scanId: string
  account: string
  status: DriveCleanupStatus
  stopMessage: string | null
  startedAt: IsoDateString
  finishedAt: IsoDateString | null
  approval: { approvedAt: IsoDateString; fileCount: number; totalBytes: number }
  masters: readonly DriveMasterRecord[]
}

export interface DriveCleanupTotals {
  approvedFiles: number
  trashedFiles: number
  skippedFiles: number
  failedFiles: number
  unknownFiles: number
  notProcessedFiles: number
  /** Always zero. Stated so that a report cannot be misread. */
  permanentlyDeletedFiles: 0
  /** Size of all approved files. */
  estimatedRecoveryBytes: number
  /** Size of the files that are in the trash. They use storage until it is emptied. */
  trashedBytes: number
}

export interface DriveCleanupReport extends DriveCleanupSession {
  schema: 'cipherspan-drive-cleanup-report'
  schemaVersion: 1
  notice: string
  totals: DriveCleanupTotals
  files: readonly DriveCleanupFileRecord[]
}
