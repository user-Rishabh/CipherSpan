import { DriveIndex } from '@/core/drive/drive-index'
import {
  DriveError,
  type DriveEntry,
  type DriveErrorKind,
  type DriveScanProgress,
  type DriveScanState,
  type DriveSource,
} from '@/core/drive/drive-types'
import { ObservableState } from '@/core/observable-state'

export const DRIVE_PUBLISH_INTERVAL_MS = 200

const INITIAL_STATE: DriveScanState = {
  progress: {
    scanId: null,
    status: 'idle',
    elapsedMs: 0,
    filesDiscovered: 0,
    filesByClass: new DriveIndex().countByClass(),
    failedRequests: 0,
    unreadableEntries: 0,
    pagesRead: 0,
    waitingMs: null,
  },
  files: [],
  finishedAt: null,
  failure: null,
}

type FinalStatus = Extract<DriveScanProgress['status'], 'completed' | 'cancelled' | 'failed'>

/** Mutable working data of the running scan. */
interface ActiveScan {
  id: string
  controller: AbortController
  startedTick: number
  timer: ReturnType<typeof setInterval>
  index: DriveIndex
  rootFolderId: string | null
  failedRequests: number
  unreadableEntries: number
  pagesRead: number
  waitingMs: number | null
}

/** Owns the lifecycle of a Drive scan. Works on metadata only and never changes Drive. */
export class DriveScanManager {
  readonly #source: DriveSource
  readonly #state = new ObservableState<DriveScanState>(INITIAL_STATE)
  #active: ActiveScan | null = null

  constructor(source: DriveSource) {
    this.#source = source
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  readonly start = async (): Promise<void> => {
    if (this.#active) return
    const scan: ActiveScan = {
      id: crypto.randomUUID(),
      controller: new AbortController(),
      startedTick: performance.now(),
      timer: setInterval(() => this.#publish(scan), DRIVE_PUBLISH_INTERVAL_MS),
      index: new DriveIndex(),
      rootFolderId: null,
      failedRequests: 0,
      unreadableEntries: 0,
      pagesRead: 0,
      waitingMs: null,
    }
    this.#active = scan
    this.#state.set(INITIAL_STATE)
    this.#publish(scan)

    const { signal } = scan.controller
    const options = {
      signal,
      onWait: (delayMs: number | null) => {
        scan.waitingMs = delayMs
      },
    }
    try {
      await this.#readRoot(scan, options)
      for await (const entries of this.#source.listPages(options)) {
        // After a cancel the scan is already finished; drop anything still in flight.
        if (signal.aborted) return
        scan.pagesRead += 1
        for (const entry of entries) addEntry(scan, entry)
      }
      this.#finish(scan, 'completed')
    } catch (error) {
      if (this.#active === scan) scan.failedRequests += 1
      this.#finish(scan, 'failed', getKind(error))
    }
  }

  /** Stops at once and keeps the files found so far. */
  readonly cancel = (): void => {
    const scan = this.#active
    if (!scan) return
    scan.controller.abort()
    this.#finish(scan, 'cancelled')
  }

  /** Forgets all results, for example when the account is disconnected. */
  readonly clear = (): void => {
    this.cancel()
    this.#state.set(INITIAL_STATE)
  }

  /** Only used to label folders, so the scan can go on without it. */
  async #readRoot(
    scan: ActiveScan,
    options: Parameters<DriveSource['getRootFolderId']>[0],
  ): Promise<void> {
    try {
      scan.rootFolderId = await this.#source.getRootFolderId(options)
    } catch (error) {
      const kind = getKind(error)
      // These would fail every later request as well.
      if (kind !== 'unexpected' && kind !== 'server' && kind !== 'not-found') throw error
      scan.failedRequests += 1
    }
  }

  #publish(scan: ActiveScan): void {
    if (this.#active !== scan) return
    this.#state.set({ ...this.#state.get(), progress: toProgress(scan, 'scanning') })
  }

  #finish(scan: ActiveScan, status: FinalStatus, failure: DriveErrorKind | null = null): void {
    if (this.#active !== scan) return
    this.#active = null
    clearInterval(scan.timer)
    scan.waitingMs = null
    this.#state.set({
      progress: toProgress(scan, status),
      files: scan.index.toFileNodes(scan.id, scan.rootFolderId),
      finishedAt: new Date().toISOString(),
      failure,
    })
  }
}

function addEntry(scan: ActiveScan, entry: DriveEntry): void {
  switch (entry.type) {
    case 'file':
      scan.index.addFile(entry.file)
      return
    case 'folder':
      scan.index.addFolder(entry.folder)
      return
    case 'invalid':
      scan.unreadableEntries += 1
      return
    case 'trashed':
  }
}

function toProgress(scan: ActiveScan, status: FinalStatus | 'scanning'): DriveScanProgress {
  return {
    scanId: scan.id,
    status,
    elapsedMs: performance.now() - scan.startedTick,
    filesDiscovered: scan.index.fileCount,
    filesByClass: scan.index.countByClass(),
    failedRequests: scan.failedRequests,
    unreadableEntries: scan.unreadableEntries,
    pagesRead: scan.pagesRead,
    waitingMs: scan.waitingMs,
  }
}

function getKind(error: unknown): DriveErrorKind {
  return error instanceof DriveError ? error.kind : 'unexpected'
}
