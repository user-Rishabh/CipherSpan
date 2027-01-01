import { HashQueue, type HashQueueOptions } from '@/core/hashing/hash-queue'
import { HashSessionError, type HashingState, type OpenFile } from '@/core/hashing/hash-types'
import { ObservableState } from '@/core/observable-state'
import type { ActiveHashJob, FileNode, HashFailure, HashingProgress, HashOutcome } from '@/types'

/** How often a running session publishes its state, however many files it handles. */
export const HASH_PUBLISH_INTERVAL_MS = 200

export const MAX_FAILURE_DETAILS = 200

const UNEXPECTED_FAILURE = 'The check stopped because of an unexpected problem. Try again.'
const ACCESS_DENIED =
  'CipherSpan no longer has permission to read this folder. Allow access when asked, or select the folder again.'

const INITIAL_PROGRESS: HashingProgress = {
  scanId: null,
  status: 'idle',
  elapsedMs: 0,
  totalFiles: 0,
  totalBytes: 0,
  filesHashed: 0,
  filesFailed: 0,
  filesCancelled: 0,
  filesRemaining: 0,
  bytesProcessed: 0,
  fraction: 0,
  activeJobs: [],
}

export interface HashManagerOptions extends HashQueueOptions {
  /** Confirms file access, asking the user if needed. Resolves to false when denied. */
  ensureAccess: () => Promise<boolean>
  /** Receives every outcome once, when the session ends for whatever reason. */
  onFinish: (scanId: string, outcomes: ReadonlyMap<string, HashOutcome>) => void
}

export interface StartHashingOptions {
  /** Hashes files again that already have hashes. */
  includeHashed?: boolean
  /** Optional per-session file opener (e.g., to reuse handles opened during pre-filtering). */
  openFile?: OpenFile
}

type FinalStatus = Extract<HashingProgress['status'], 'completed' | 'cancelled' | 'failed'>

/** Mutable working data of the running session. Never exposed directly. */
interface Session {
  scanId: string
  files: readonly FileNode[]
  totalBytes: number
  startedTick: number
  queue: HashQueue | null
  /** Settles when the user stops, because a file that is being opened can keep the queue waiting. */
  stopped: Promise<void>
  stop: () => void
  timer: ReturnType<typeof setInterval> | undefined
  outcomes: Map<string, HashOutcome>
  active: Map<string, ActiveHashJob>
  failures: HashFailure[]
  hashed: number
  failed: number
  /** Bytes read for files that already have an outcome. */
  settledBytesRead: number
  /** Full size of files that already have an outcome. */
  settledSize: number
}

/** Owns the hashing lifecycle. Allows one session at a time. */
export class HashManager {
  readonly #options: HashManagerOptions
  readonly #state = new ObservableState<HashingState>({
    progress: INITIAL_PROGRESS,
    failures: [],
    failureMessage: null,
  })
  #session: Session | null = null

  constructor(options: HashManagerOptions) {
    this.#options = options
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  /** Hashes the given files, leaving out those already hashed unless asked otherwise. */
  readonly start = async (
    scanId: string,
    files: readonly FileNode[],
    { includeHashed = false, openFile }: StartHashingOptions = {},
  ): Promise<void> => {
    if (this.#session) return

    const queued = new Map<string, FileNode>()
    for (const file of files) {
      if (includeHashed || file.hashStatus !== 'hashed') queued.set(file.id, file)
    }
    if (queued.size === 0) return

    const session = createSession(scanId, [...queued.values()])
    this.#session = session
    this.#publish(session, 'preparing')

    try {
      const granted = await this.#options.ensureAccess()
      if (this.#session !== session) return
      if (!granted) throw new HashSessionError(ACCESS_DENIED)

      session.startedTick = performance.now()
      session.queue = this.#createQueue(session, openFile)
      session.timer = setInterval(() => this.#publish(session, 'hashing'), HASH_PUBLISH_INTERVAL_MS)
      this.#publish(session, 'hashing')
      await Promise.race([session.queue.run(), session.stopped])
      this.#finish(session, 'completed')
    } catch (error) {
      this.#finish(
        session,
        'failed',
        error instanceof HashSessionError ? error.message : UNEXPECTED_FAILURE,
      )
    }
  }

  /** Stops at once. Files already hashed keep their hashes; the rest are marked cancelled. */
  readonly cancel = (): void => {
    const session = this.#session
    if (!session) return
    session.queue?.stop()
    for (const file of session.files) {
      if (!session.outcomes.has(file.id)) session.outcomes.set(file.id, { status: 'cancelled' })
    }
    this.#finish(session, 'cancelled')
    session.stop()
  }

  #createQueue(session: Session, openFile?: OpenFile): HashQueue {
    const queueOptions = openFile ? { ...this.#options, openFile } : this.#options
    return new HashQueue(session.files, queueOptions, {
      onStart: (file) => {
        session.active.set(file.id, {
          fileId: file.id,
          path: file.relativePath,
          sizeBytes: file.sizeBytes ?? 0,
          bytesProcessed: 0,
        })
      },
      onProgress: (file, bytesProcessed) => {
        const job = session.active.get(file.id)
        if (job) session.active.set(file.id, { ...job, bytesProcessed })
      },
      onOutcome: (file, outcome) => {
        // A failing sibling lane may have ended the session already.
        if (this.#session === session) settle(session, file, outcome)
      },
    })
  }

  #finish(session: Session, status: FinalStatus, failureMessage: string | null = null): void {
    if (this.#session !== session) return
    this.#session = null
    clearInterval(session.timer)

    // Results are recorded first, so nobody sees a finished session without them.
    this.#options.onFinish(session.scanId, session.outcomes)
    this.#publish(session, status, failureMessage)
  }

  #publish(
    session: Session,
    status: HashingProgress['status'],
    failureMessage: string | null = null,
  ): void {
    const isFinal = status === 'completed' || status === 'cancelled' || status === 'failed'
    this.#state.set({
      progress: toProgress(session, status, isFinal),
      failures: isFinal ? session.failures : [],
      failureMessage,
    })
  }
}

function createSession(scanId: string, files: readonly FileNode[]): Session {
  let stop = () => {}
  const stopped = new Promise<void>((resolve) => (stop = resolve))
  return {
    stopped,
    stop: () => stop(),
    scanId,
    files,
    totalBytes: files.reduce((total, file) => total + (file.sizeBytes ?? 0), 0),
    startedTick: performance.now(),
    queue: null,
    timer: undefined,
    outcomes: new Map(),
    active: new Map(),
    failures: [],
    hashed: 0,
    failed: 0,
    settledBytesRead: 0,
    settledSize: 0,
  }
}

function settle(session: Session, file: FileNode, outcome: HashOutcome): void {
  session.settledBytesRead += session.active.get(file.id)?.bytesProcessed ?? 0
  session.settledSize += file.sizeBytes ?? 0
  session.active.delete(file.id)
  session.outcomes.set(file.id, outcome)

  if (outcome.status === 'hashed') session.hashed += 1
  if (outcome.status === 'failed') {
    session.failed += 1
    if (session.failures.length < MAX_FAILURE_DETAILS) {
      session.failures.push({ path: file.relativePath, reason: outcome.reason })
    }
  }
}

function toProgress(
  session: Session,
  status: HashingProgress['status'],
  isFinal: boolean,
): HashingProgress {
  const { files, totalBytes, hashed, failed } = session
  const activeJobs = [...session.active.values()]
  const activeBytes = activeJobs.reduce((total, job) => total + job.bytesProcessed, 0)

  return {
    scanId: session.scanId,
    status,
    elapsedMs: performance.now() - session.startedTick,
    totalFiles: files.length,
    totalBytes,
    filesHashed: hashed,
    filesFailed: failed,
    filesCancelled: status === 'cancelled' ? files.length - hashed - failed : 0,
    filesRemaining: status === 'cancelled' ? 0 : files.length - hashed - failed,
    bytesProcessed: session.settledBytesRead + activeBytes,
    // Bytes track the work best, but say nothing when every file is empty.
    fraction:
      totalBytes > 0
        ? (session.settledSize + activeBytes) / totalBytes
        : (hashed + failed) / files.length,
    activeJobs: isFinal ? [] : activeJobs,
  }
}
