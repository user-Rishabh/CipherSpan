import type { IsoDateString } from './common'

export type ScanStatus =
  | 'idle'
  | 'discovering'
  | 'hashing'
  | 'matching'
  | 'completed'
  | 'cancelled'
  | 'failed'

/** A file that could not be read. One unreadable file does not fail the scan. */
export interface ScanIssue {
  fileId: string | null
  message: string
}

export interface ScanProgress {
  scanId: string
  status: ScanStatus
  filesDiscovered: number
  filesProcessed: number
  bytesProcessed: number
  /** Null while discovery is still running and the total is unknown. */
  totalBytes: number | null
  currentFileName: string | null
  issues: readonly ScanIssue[]
}

/** Saved result of a finished scan, as listed on the overview. */
export interface ScanSummary {
  id: string
  status: Extract<ScanStatus, 'completed' | 'cancelled' | 'failed'>
  sourceIds: readonly string[]
  startedAt: IsoDateString
  finishedAt: IsoDateString
  filesScanned: number
  duplicateGroups: number
  recoverableBytes: number
}
