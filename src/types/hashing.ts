/** Lowercase hexadecimal digests of a file's complete contents. */
export interface ContentHashes {
  md5: string
  sha256: string
}

export type ChecksumAlgorithm = keyof ContentHashes

/** A digest that always carries its algorithm, so unlike values cannot be compared by mistake. */
export interface ContentFingerprint {
  algorithm: ChecksumAlgorithm
  value: string
}

export type HashFailureReason =
  | 'permission-denied'
  | 'not-found'
  | 'unreadable'
  /** The file no longer matches the size or date recorded by the scan. */
  | 'changed'
  /** No data arrived for minutes, as with a file that is only stored online. */
  | 'stalled'
  | 'worker-failed'
  | 'hash-error'

export type HashStatus =
  | 'pending'
  | 'hashed'
  | 'failed'
  | 'cancelled'
  /** Not read, because no other file of the scan has its size. Says nothing about other places. */
  | 'unique-size'

/** What became of one file in a hashing session. */
export type HashOutcome =
  | { status: 'hashed'; hashes: ContentHashes }
  | { status: 'failed'; reason: HashFailureReason }
  | { status: 'cancelled' }

export type HashingStatus =
  | 'idle'
  /** Confirming file access and starting workers. */
  | 'preparing'
  | 'hashing'
  | 'completed'
  | 'cancelled'
  | 'failed'

export interface ActiveHashJob {
  fileId: string
  path: string
  sizeBytes: number
  bytesProcessed: number
}

export interface HashFailure {
  path: string
  reason: HashFailureReason
}

export interface HashingProgress {
  /** The scan whose files are being hashed. */
  scanId: string | null
  status: HashingStatus
  elapsedMs: number
  totalFiles: number
  totalBytes: number
  filesHashed: number
  filesFailed: number
  filesCancelled: number
  /** Files with no outcome yet, including the active ones. */
  filesRemaining: number
  /** Bytes read and hashed, including parts of files that did not finish. */
  bytesProcessed: number
  /** Share of the session's work that is settled, from 0 to 1. */
  fraction: number
  activeJobs: readonly ActiveHashJob[]
}
