import type { IsoDateString } from './common'

export type ScanStatus =
  | 'idle'
  | 'requesting-permission'
  | 'scanning'
  | 'completed'
  | 'cancelled'
  | 'failed'

export type FinishedScanStatus = Extract<ScanStatus, 'completed' | 'cancelled' | 'failed'>

export type ScanIssueReason =
  | 'permission-denied'
  | 'not-found'
  | 'unreadable'
  /** An entry that is neither a regular file nor a folder. */
  | 'unsupported-entry'
  /** A folder nested so deeply that it is probably a link loop. */
  | 'too-deep'

/** Something the scan could not include. An issue never ends the scan by itself. */
export interface ScanIssue {
  path: string
  entry: 'file' | 'directory'
  reason: ScanIssueReason
}

export interface ScanProgress {
  /** Null until the first scan starts. */
  scanId: string | null
  status: ScanStatus
  startedAt: IsoDateString | null
  elapsedMs: number
  /** Folder or file reached most recently. Null when no scan is running. */
  currentPath: string | null
  filesDiscovered: number
  bytesDiscovered: number
  /** Files that were found but left out of the results. */
  filesSkipped: number
  /** Files and folders that could not be read. */
  errorCount: number
}

/** Result of a finished scan, as listed on the overview. */
export interface ScanSummary {
  id: string
  status: FinishedScanStatus
  rootName: string
  startedAt: IsoDateString
  finishedAt: IsoDateString
  filesScanned: number
  bytesScanned: number
  /** Null until duplicate matching has run for this scan. */
  duplicateGroups: number | null
  recoverableBytes: number | null
}
