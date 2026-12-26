import { ImageError, type ImageProblem } from '@/core/similarity/image-types'
import type {
  CreateImageWorker,
  ImageRequest,
  ImageResponse,
  ImageTask,
  ImageTasks,
  ImageWorkerLike,
} from '@/core/similarity/image-worker-types'

/** A damaged file can keep a decoder busy for ever. Its worker is then replaced. */
export const TASK_TIMEOUT_MS = 60_000
/** Workers in a row that end without having started. */
const MAX_FAILED_STARTS = 3

/** No picture can be opened at all, so there is no point in going on. */
export class ImagePoolError extends Error {
  override name = 'ImagePoolError'
}

interface Job {
  request: ImageRequest
  resolve: (output: never) => void
  reject: (error: Error) => void
}

interface Lane {
  worker: ImageWorkerLike
  isReady: boolean
  job: Job | null
  timer: ReturnType<typeof setTimeout> | undefined
}

/**
 * Runs tasks in a few workers, one at a time in each, so that only as many pictures are in memory.
 * If a worker breaks down or hangs, only the file it was working on is lost.
 */
export class ImageWorkerPool {
  readonly #createWorker: CreateImageWorker
  readonly #size: number
  readonly #timeoutMs: number
  readonly #lanes = new Set<Lane>()
  #waiting: Job[] = []
  #nextId = 0
  #failedStarts = 0
  #isClosed = false

  constructor(createWorker: CreateImageWorker, size: number, timeoutMs = TASK_TIMEOUT_MS) {
    this.#createWorker = createWorker
    this.#size = Math.max(1, size)
    this.#timeoutMs = timeoutMs
  }

  /** Rejects with an `ImageError` for this task, or an `ImagePoolError` if nothing works. */
  run<T extends ImageTask>(
    task: T,
    input: ImageTasks[T]['input'],
  ): Promise<ImageTasks[T]['output']> {
    if (this.#isClosed) return Promise.reject(new ImagePoolError('The pool is closed'))
    this.#nextId += 1
    const request = { id: this.#nextId, task, input } as ImageRequest
    return new Promise((resolve, reject) => {
      this.#waiting.push({ request, resolve: resolve as (output: never) => void, reject })
      this.#assign()
    })
  }

  /** Ends all threads at once. Unfinished tasks are rejected. */
  close(): void {
    if (this.#isClosed) return
    this.#isClosed = true
    const jobs = [...this.#lanes].flatMap(({ job }) => job ?? []).concat(this.#waiting)
    this.#waiting = []
    for (const lane of this.#lanes) this.#end(lane)
    for (const { reject } of jobs) reject(new ImagePoolError('The pool was closed'))
  }

  #assign(): void {
    if (this.#isClosed) return
    for (const lane of this.#lanes) {
      if (!lane.isReady || lane.job) continue
      const job = this.#waiting.shift()
      if (!job) return
      lane.job = job
      lane.timer = setTimeout(() => this.#replace(lane), this.#timeoutMs)
      lane.worker.postMessage(job.request)
    }
    const starting = [...this.#lanes].filter(({ isReady }) => !isReady).length
    if (this.#waiting.length > starting && this.#lanes.size < this.#size) {
      this.#open()
      this.#assign()
    }
  }

  #open(): void {
    const lane: Lane = { worker: this.#createWorker(), isReady: false, job: null, timer: undefined }
    this.#lanes.add(lane)
    lane.worker.onmessage = ({ data }) => this.#receive(lane, data)
    lane.worker.onerror = (event) => {
      event.preventDefault?.()
      this.#replace(lane)
    }
    lane.worker.onmessageerror = () => this.#replace(lane)
  }

  #receive(lane: Lane, message: ImageResponse): void {
    if (!this.#lanes.has(lane)) return
    if (message.type === 'ready') {
      lane.isReady = true
      this.#failedStarts = 0
      this.#assign()
      return
    }
    const { job } = lane
    if (!job || job.request.id !== message.id) return
    clearTimeout(lane.timer)
    lane.job = null
    if (message.type === 'done') job.resolve(message.output as never)
    else job.reject(new ImageError(message.problem))
    this.#assign()
  }

  #replace(lane: Lane): void {
    if (!this.#lanes.has(lane)) return
    const { job, isReady } = lane
    this.#end(lane)
    job?.reject(new ImageError('failed' satisfies ImageProblem))
    if (!isReady) this.#failedStarts += 1
    if (this.#failedStarts < MAX_FAILED_STARTS) return this.#assign()
    const waiting = this.#waiting
    this.#waiting = []
    for (const { reject } of waiting) reject(new ImagePoolError("The workers can't be started"))
  }

  #end(lane: Lane): void {
    clearTimeout(lane.timer)
    lane.worker.terminate()
    this.#lanes.delete(lane)
  }
}
