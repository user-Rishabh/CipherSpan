import { classifyFileError } from '@/core/file-errors'
import {
  HashFileError,
  HashSessionError,
  type CreateWorker,
  type OpenFile,
} from '@/core/hashing/hash-types'
import { hasChangedSinceScan } from '@/core/hashing/hash-utils'
import { HashWorkerClient } from '@/core/hashing/hash-worker-client'
import { HEARTBEAT_INTERVAL_MS } from '@/core/hashing/hash-worker-host'
import type { FileNode, HashFailureReason, HashOutcome } from '@/types'

/** Crashes in a row before a lane gives up instead of starting another worker. */
export const MAX_CONSECUTIVE_CRASHES = 3

/** A file that delivers nothing for this long is given up, and the next one follows. */
export const NO_DATA_LIMIT_MS = 3 * 60_000

export interface HashQueueOptions {
  createWorker: CreateWorker
  openFile: OpenFile
  concurrency: number
  chunkSize: number
}

export interface HashQueueEvents {
  onStart: (file: FileNode) => void
  onProgress: (file: FileNode, bytesProcessed: number) => void
  onOutcome: (file: FileNode, outcome: HashOutcome) => void
}

/**
 * Hashes a list of files with a fixed number of lanes. Each lane owns one worker
 * and handles one file at a time, so at most `concurrency` chunks are in memory.
 */
export class HashQueue {
  readonly #options: HashQueueOptions
  readonly #events: HashQueueEvents
  readonly #files: readonly FileNode[]
  readonly #workers = new Set<HashWorkerClient>()
  #next = 0
  #stopped = false

  constructor(files: readonly FileNode[], options: HashQueueOptions, events: HashQueueEvents) {
    this.#files = files
    this.#options = options
    this.#events = events
  }

  /**
   * Resolves when every file has an outcome or the queue is stopped. Rejects with
   * a `HashSessionError` when the remaining files cannot be processed at all.
   */
  async run(): Promise<void> {
    const lanes = Math.min(this.#options.concurrency, this.#files.length)
    try {
      await Promise.all(Array.from({ length: lanes }, () => this.#runLane()))
    } finally {
      this.stop()
    }
  }

  /** Terminates the workers, which interrupts files that are part-way through. */
  stop(): void {
    this.#stopped = true
    for (const worker of this.#workers) worker.close()
    this.#workers.clear()
  }

  async #runLane(): Promise<void> {
    let worker: HashWorkerClient | null = null
    let crashes = 0

    while (!this.#stopped && this.#next < this.#files.length) {
      if (!worker || worker.isClosed) {
        if (worker) this.#workers.delete(worker)
        worker = crashes < MAX_CONSECUTIVE_CRASHES ? await this.#startWorker() : null
        if (!worker) {
          this.#leave()
          return
        }
      }

      // Another lane may have taken the last file while this worker was starting.
      const file = this.#files[this.#next]
      if (this.#stopped || !file) break
      this.#next += 1

      this.#events.onStart(file)
      const outcome = await this.#process(file, worker)
      if (this.#stopped) return

      // A file that never arrives costs its worker too, but says nothing against the next one.
      const isStalled = outcome.status === 'failed' && outcome.reason === 'stalled'
      if (!isStalled) crashes = worker.isClosed ? crashes + 1 : 0
      this.#events.onOutcome(file, outcome)
    }

    if (worker) {
      worker.close()
      this.#workers.delete(worker)
    }
  }

  /** One lane may fail while others carry on. Only losing them all ends the session. */
  #leave(): void {
    if (this.#stopped || [...this.#workers].some((worker) => !worker.isClosed)) return
    throw new HashSessionError(
      "Your browser couldn't keep checking the files. Close other tabs or reload the page, then try again.",
    )
  }

  async #startWorker(): Promise<HashWorkerClient | null> {
    let worker: HashWorkerClient | undefined
    try {
      worker = HashWorkerClient.open(this.#options.createWorker)
      this.#workers.add(worker)
      await worker.whenReady()
      return worker
    } catch {
      if (worker) this.#workers.delete(worker)
      return null
    }
  }

  async #process(file: FileNode, worker: HashWorkerClient): Promise<HashOutcome> {
    try {
      const blob = await this.#openUnchanged(file)
      const hashes = await worker.hash(
        blob,
        this.#options.chunkSize,
        (bytes) => {
          if (!this.#stopped) this.#events.onProgress(file, bytes)
        },
        NO_DATA_LIMIT_MS / HEARTBEAT_INTERVAL_MS,
      )
      // A file edited while it was being read could yield hashes of mixed content.
      await this.#openUnchanged(file)
      return { status: 'hashed', hashes }
    } catch (error) {
      if (this.#stopped) return { status: 'cancelled' }
      if (error instanceof HashSessionError) throw error
      return { status: 'failed', reason: await this.#explain(file, error) }
    }
  }

  async #openUnchanged(file: FileNode): Promise<File> {
    const current = await withLimit(this.#options.openFile(file))
    if (hasChangedSinceScan(file, current)) throw new HashFileError('changed')
    return current
  }

  async #explain(file: FileNode, error: unknown): Promise<HashFailureReason> {
    const reason = error instanceof HashFileError ? error.reason : classifyFileError(error)
    if (reason !== 'unreadable') return reason

    // Browsers report a changed or deleted file as a plain read error, so look again.
    try {
      await this.#openUnchanged(file)
      return reason
    } catch (secondError) {
      if (secondError instanceof HashSessionError) throw secondError
      return secondError instanceof HashFileError
        ? secondError.reason
        : classifyFileError(secondError)
    }
  }
}

/** Opening a file that is only stored online can wait for ever as well. */
async function withLimit<T>(opening: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new HashFileError('stalled')), NO_DATA_LIMIT_MS)
  })
  try {
    return await Promise.race([opening, limit])
  } finally {
    clearTimeout(timer)
  }
}
