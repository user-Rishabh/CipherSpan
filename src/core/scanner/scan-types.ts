import type { CleanupAccess } from '@/core/cleanup/cleanup-types'
import type {
  FileNode,
  IsoDateString,
  ScanIssue,
  ScanProgress,
  ScanSummary,
} from '@/types'

/** What a source adapter reports while it walks its files. */
export type ScanEvent =
  | { type: 'directory'; path: string }
  | { type: 'file'; file: FileNode }
  | { type: 'issue'; issue: ScanIssue }

export interface ScanOptions {
  scanId: string
  signal: AbortSignal
  /** Overrides the adaptive metadata batch size (mainly for testing/benchmarking). */
  batchSize?: number
}

/**
 * A folder the user has granted access to. Adapters implement this, which keeps
 * the scan manager independent of any particular storage API.
 */
export interface ScanRoot {
  name: string
  /** Confirms access, asking the user again if needed. Resolves to false when denied. */
  ensureAccess: () => Promise<boolean>
  /**
   * Yields events until the walk ends or `signal` aborts. Problems with single
   * entries are yielded as issues. Throws only when the whole scan cannot go on.
   */
  scan: (options: ScanOptions) => AsyncIterable<ScanEvent>
  /** Operations for deleting approved files. Absent when the source has none. */
  cleanup?: CleanupAccess
}

/** Asks the user for a folder. Resolves to null when they dismiss the request. */
export type PickScanRoot = () => Promise<ScanRoot | null>

/** An error whose message is written for the user. */
export class ScanError extends Error {
  override name = 'ScanError'
}

/** Immutable view of the scanner. Unchanged parts keep their identity between updates. */
export interface ScannerState {
  progress: ScanProgress
  root: { name: string; grantedAt: IsoDateString } | null
  /** Filled in when the scan ends, so a running scan does not copy a growing list. */
  files: readonly FileNode[]
  /** Details of the first issues only. `progress` holds the exact counts. */
  issues: readonly ScanIssue[]
  /** Why the latest scan, or the latest attempt to open a folder, failed. */
  failureMessage: string | null
  /** Scans finished since the page was opened, newest first. */
  history: readonly ScanSummary[]
}
