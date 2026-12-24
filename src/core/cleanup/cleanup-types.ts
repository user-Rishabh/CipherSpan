import type {
  CleanupFileRecord,
  CleanupProgress,
  CleanupReport,
  CleanupSession,
  FileNode,
  MasterRecommendation,
} from '@/types'

export type CleanupSupport =
  | { supported: true }
  | { supported: false; reason: 'cannot-remove' | 'cannot-rename' }

/**
 * File operations for one scanned folder. Every method works on the original
 * handles from the scan. Errors are passed on as the browser raised them.
 */
export interface CleanupAccess {
  getSupport: () => CleanupSupport
  /** Asks for permission to change the folder. Must follow a user action. */
  requestAccess: () => Promise<boolean>
  hasAccess: () => Promise<boolean>
  /** Whether the file is where the scan found it, below the scanned folder. */
  isInScannedPlace: (file: FileNode) => Promise<boolean>
  isSameEntry: (a: FileNode, b: FileNode) => Promise<boolean>
  open: (file: FileNode) => Promise<File>
  /** Renames the file within its folder. */
  setAside: (file: FileNode, temporaryName: string) => Promise<void>
  /** Gives the file its own name back. Rejects if that name has been taken. */
  restore: (file: FileNode) => Promise<void>
  remove: (file: FileNode) => Promise<void>
}

export interface CleanupGroup {
  id: string
  sha256: string
  sizeBytes: number
  retained: FileNode
  candidates: readonly FileNode[]
  recommendation: MasterRecommendation | null
  /** Changes whenever the group is staged again, so earlier approvals lapse. */
  approvalKey: string
}

/** What could be deleted right now. Being listed here is not an approval. */
export interface CleanupPlan {
  scanId: string
  rootName: string
  groups: readonly CleanupGroup[]
  /** Staged groups whose files do not match the current scan. */
  unavailableGroups: number
}

export interface ApprovedFile {
  groupId: string
  fileId: string
  approvalKey: string
}

/** The user's final confirmation, for exactly these files. It is used once. */
export interface CleanupApproval {
  approvedAt: string
  scanId: string
  files: readonly ApprovedFile[]
  totalBytes: number
}

/** Keeps the audit trail. Records are written before a file is touched. */
export interface CleanupStore {
  load: () => Promise<readonly CleanupReport[]>
  saveSession: (session: CleanupSession) => Promise<void>
  saveFiles: (sessionId: string, files: readonly CleanupFileRecord[]) => Promise<void>
  deleteSession: (sessionId: string) => Promise<void>
}

export interface CleanupState {
  status: 'idle' | 'running' | 'finished'
  /** File IDs selected for deletion, with the approval key they were selected under. */
  selection: ReadonlyMap<string, string>
  progress: CleanupProgress | null
  /** Result of the cleanup that ended most recently on this visit. */
  report: CleanupReport | null
  /** Earlier cleanups, newest first. */
  pastReports: readonly CleanupReport[]
  /** Files deleted by any recorded cleanup. */
  deletedIds: ReadonlySet<string>
  /** Why a cleanup could not start. */
  startError: string | null
}
