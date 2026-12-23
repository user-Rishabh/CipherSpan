import type {
  ContentHashes,
  FileNode,
  HashFailure,
  HashFailureReason,
  HashingProgress,
} from '@/types'

/** Main thread to worker. A `Blob` is sent as a reference; its bytes are not copied. */
export interface HashRequest {
  type: 'hash'
  jobId: string
  blob: Blob
  chunkSize: number
}

/** Worker to main thread. */
export type HashResponse =
  /** The hash library has loaded and the worker accepts jobs. */
  | { type: 'ready' }
  | { type: 'init-failed'; message: string }
  /** Sent on a timer during a job, so that a dead worker can be told from a slow disk. */
  | { type: 'heartbeat' }
  | { type: 'progress'; jobId: string; bytesProcessed: number }
  | { type: 'done'; jobId: string; hashes: ContentHashes; bytesProcessed: number }
  | { type: 'failed'; jobId: string; reason: HashFailureReason }

/** The parts of `Worker` the engine uses, so tests can supply their own. */
export interface WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
  postMessage: (message: HashRequest) => void
  terminate: () => void
}

export type CreateWorker = () => WorkerLike

/**
 * Gets the current contents of a scanned file. Rejects with a `HashSessionError`
 * when no further file can be opened, or with any other error for this file only.
 */
export type OpenFile = (file: FileNode) => Promise<File>

/** A problem with one file. The session continues with the next one. */
export class HashFileError extends Error {
  override name = 'HashFileError'
  readonly reason: HashFailureReason

  constructor(reason: HashFailureReason, options?: ErrorOptions) {
    super(reason, options)
    this.reason = reason
  }
}

/** A problem that ends the session. The message is written for the user. */
export class HashSessionError extends Error {
  override name = 'HashSessionError'
}

export interface HashingState {
  progress: HashingProgress
  /** Details of the first failures only. `progress` holds the exact count. */
  failures: readonly HashFailure[]
  /** Why the session stopped early. Null unless the status is `failed`. */
  failureMessage: string | null
}
