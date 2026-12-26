import {
  HashFileError,
  type CreateWorker,
  type HashResponse,
  type WorkerLike,
} from '@/core/hashing/hash-types'
import { HEARTBEAT_INTERVAL_MS } from '@/core/hashing/hash-worker-host'
import type { ContentHashes } from '@/types'

/** Consecutive silent checks after which a busy worker is taken to be dead. */
const MAX_SILENT_CHECKS = 10

interface PendingJob {
  id: string
  /** Heartbeats without new data after which the file is given up. */
  maxQuietBeats: number
  onProgress: (bytesProcessed: number) => void
  resolve: (hashes: ContentHashes) => void
  reject: (error: HashFileError) => void
}

/**
 * Main-thread side of one worker. Turns its messages into promises, and makes
 * sure a job always settles even if the worker dies without saying so.
 */
export class HashWorkerClient {
  readonly #worker: WorkerLike
  readonly #ready: Promise<void>
  #settleReady: { resolve: () => void; reject: (error: Error) => void } | null = null
  #job: PendingJob | null = null
  #nextJob = 0
  #silentChecks = 0
  /** Heartbeats since the last data. The worker is fine then, but the file doesn't arrive. */
  #quietBeats = 0
  #watchdog: ReturnType<typeof setInterval> | undefined
  #closed = false

  private constructor(worker: WorkerLike) {
    this.#worker = worker
    this.#ready = new Promise((resolve, reject) => {
      this.#settleReady = { resolve, reject }
    })
    worker.onmessage = (event: MessageEvent<HashResponse>) => this.#receive(event.data)
    worker.onerror = (event) => {
      event.preventDefault?.()
      this.close()
    }
    worker.onmessageerror = () => this.close()
  }

  /** Creates a client straight away, so it can be closed while the worker is loading. */
  static open(createWorker: CreateWorker): HashWorkerClient {
    return new HashWorkerClient(createWorker())
  }

  /** Rejects if the worker cannot start. */
  whenReady(): Promise<void> {
    return this.#ready
  }

  get isClosed(): boolean {
    return this.#closed
  }

  hash(
    blob: Blob,
    chunkSize: number,
    onProgress: (bytesProcessed: number) => void,
    maxQuietBeats = Infinity,
  ): Promise<ContentHashes> {
    if (this.#closed) return Promise.reject(new HashFileError('worker-failed'))
    if (this.#job) throw new Error('A hashing worker handles one file at a time')

    // A fresh ID per job means a late message can never be credited to another file.
    const id = String((this.#nextJob += 1))
    return new Promise((resolve, reject) => {
      this.#quietBeats = 0
      this.#job = { id, maxQuietBeats, onProgress, resolve, reject }
      this.#startWatchdog()
      this.#worker.postMessage({ type: 'hash', jobId: id, blob, chunkSize })
    })
  }

  /** Ends the thread at once. A job in progress is rejected. */
  close(): void {
    if (this.#closed) return
    this.#closed = true
    this.#worker.terminate()
    this.#settleReady?.reject(new Error('The hashing worker stopped'))
    this.#takeJob()?.reject(new HashFileError('worker-failed'))
  }

  #receive(message: HashResponse): void {
    if (this.#closed) return
    this.#silentChecks = 0

    switch (message.type) {
      case 'ready':
        this.#settleReady?.resolve()
        this.#settleReady = null
        return
      case 'init-failed':
        this.close()
        return
      case 'heartbeat':
        this.#quietBeats += 1
        if (this.#job && this.#quietBeats >= this.#job.maxQuietBeats) {
          // Only ending the thread ends a read that waits for data.
          this.#takeJob()?.reject(new HashFileError('stalled'))
          this.close()
        }
        return
      case 'progress':
        if (message.jobId === this.#job?.id) {
          this.#quietBeats = 0
          this.#job.onProgress(message.bytesProcessed)
        }
        return
      case 'done':
        if (message.jobId === this.#job?.id) {
          this.#job.onProgress(message.bytesProcessed)
          this.#takeJob()?.resolve(message.hashes)
        }
        return
      case 'failed':
        if (message.jobId === this.#job?.id) {
          this.#takeJob()?.reject(new HashFileError(message.reason))
        }
    }
  }

  #takeJob(): PendingJob | null {
    const job = this.#job
    this.#job = null
    clearInterval(this.#watchdog)
    return job
  }

  /** Counts checks, not time, so waking a sleeping computer does not look like a failure. */
  #startWatchdog(): void {
    this.#silentChecks = 0
    this.#watchdog = setInterval(() => {
      this.#silentChecks += 1
      if (this.#silentChecks >= MAX_SILENT_CHECKS) this.close()
    }, HEARTBEAT_INTERVAL_MS)
  }
}
