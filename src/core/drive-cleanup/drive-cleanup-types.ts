import type { DriveRequestOptions } from '@/core/drive/drive-types'
import type { PlanSource } from '@/core/staging/staging-types'
import type {
  ContentFingerprint,
  DriveChecksums,
  DriveCleanupFileRecord,
  DriveCleanupReport,
  DriveCleanupSession,
  FileNode,
  IsoDateString,
  MasterRecommendation,
} from '@/types'

/** The state of one file as Google reports it right now. */
export interface DriveFileSnapshot {
  isTrashed: boolean
  isBinary: boolean
  sizeBytes: number | null
  checksums: DriveChecksums
  isOwned: boolean
  isInSharedDrive: boolean
  canTrash: boolean
}

export interface DriveTrashAccess {
  /** Reads the latest state. Safe to repeat. Rejects with a `DriveError`. */
  read: (fileId: string, options?: DriveRequestOptions) => Promise<DriveFileSnapshot>
  /** Asks once. After an error, the file may still have been moved. */
  moveToTrash: (fileId: string) => Promise<void>
}

export interface DriveCleanupFile {
  /** ID of the file within its scan. */
  id: string
  driveFileId: string
  name: string
  relativePath: string
  modifiedAt: IsoDateString | null
  checksums: DriveChecksums
  webViewLink: string | null
  ownedByMe: boolean | null
}

/** A copy to keep on this computer. This cleanup only ever reads it. */
export interface LocalMaster {
  kind: 'local'
  id: string
  name: string
  relativePath: string
  modifiedAt: IsoDateString | null
  /** The entry of the current scan, which gives access to the file. */
  file: FileNode
}

export type DriveCleanupMaster = ({ kind: 'google-drive' } & DriveCleanupFile) | LocalMaster

export interface DriveCleanupGroup {
  id: string
  /** The staging plan that proposed this group. */
  source: Exclude<PlanSource, 'local'>
  fingerprint: ContentFingerprint
  sizeBytes: number
  master: DriveCleanupMaster
  /** Further copies on this computer. They are never part of this cleanup. */
  otherLocalCopies: number
  /** Drive files only. Ones that belong to someone else are listed, but cannot be selected. */
  candidates: readonly DriveCleanupFile[]
  recommendation: MasterRecommendation | null
  /** Changes whenever the group is staged again, so earlier approvals lapse. */
  approvalKey: string
}

/** What could be moved to the trash right now. Being listed here is not an approval. */
export interface DriveCleanupPlan {
  scanId: string
  account: string
  groups: readonly DriveCleanupGroup[]
  /** Staged groups that do not match the current scan. */
  unavailableGroups: number
}

export interface DriveApprovedFile {
  groupId: string
  /** ID of the file within its scan. */
  id: string
  approvalKey: string
}

/** The user's final confirmation, for exactly these files. It is used once. */
export interface DriveCleanupApproval {
  approvedAt: IsoDateString
  scanId: string
  files: readonly DriveApprovedFile[]
  totalBytes: number
}

/** Keeps the audit trail. Records are written before a file is touched. */
export interface DriveCleanupStore {
  load: () => Promise<readonly DriveCleanupReport[]>
  saveSession: (session: DriveCleanupSession) => Promise<void>
  saveFiles: (sessionId: string, files: readonly DriveCleanupFileRecord[]) => Promise<void>
  deleteSession: (sessionId: string) => Promise<void>
}

export interface DriveCleanupProgress {
  total: number
  trashed: number
  skipped: number
  failed: number
  /** Files being checked or moved at the moment. */
  current: readonly string[]
  isCancelling: boolean
}

export interface DriveCleanupState {
  status: 'idle' | 'running' | 'finished'
  /** Scan file IDs selected for the trash, with the approval key they were selected under. */
  selection: ReadonlyMap<string, string>
  progress: DriveCleanupProgress | null
  /** Result of the cleanup that ended most recently on this visit. */
  report: DriveCleanupReport | null
  /** Earlier cleanups, newest first. */
  pastReports: readonly DriveCleanupReport[]
  /** Scan file IDs of files that a cleanup moved, or may have moved, to the trash. */
  trashedIds: ReadonlySet<string>
  /** Why a cleanup could not start. */
  startError: string | null
}
