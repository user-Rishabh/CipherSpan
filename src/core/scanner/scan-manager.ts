import type { CleanupAccess } from '@/core/cleanup/cleanup-types'
import { ObservableState } from '@/core/observable-state'
import {
  ScanError,
  type PickScanRoot,
  type ScanEvent,
  type ScannerState,
  type ScanRoot,
} from '@/core/scanner/scan-types'
import type {
  DuplicateTotals,
  FileNode,
  FinishedScanStatus,
  HashOutcome,
  ScanIssue,
  ScanSummary,
} from '@/types'

/** How often a running scan publishes its state, however many files it finds. */
export const PUBLISH_INTERVAL_MS = 200

/** Limits memory use when a large part of the tree is unreadable. */
export const MAX_ISSUE_DETAILS = 200

const UNEXPECTED_FAILURE = 'The scan stopped because of an unexpected problem. Try scanning again.'

const INITIAL_STATE: ScannerState = {
  progress: {
    scanId: null,
    status: 'idle',
    startedAt: null,
    elapsedMs: 0,
    currentPath: null,
    filesDiscovered: 0,
    bytesDiscovered: 0,
    filesSkipped: 0,
    errorCount: 0,
  },
  root: null,
  files: [],
  issues: [],
  failureMessage: null,
  history: [],
}

/** Mutable working data of one running scan. Never exposed directly. */
interface ActiveScan {
  id: string
  root: ScanRoot
  controller: AbortController
  startedAt: Date
  startedTick: number
  timer: ReturnType<typeof setInterval>
  files: FileNode[]
  issues: ScanIssue[]
  currentPath: string
  bytes: number
  skipped: number
  errors: number
}

/**
 * Owns the scan lifecycle. Events only update the working data of the active
 * scan; a timer turns that into published state, so subscribers are notified at
 * a fixed rate instead of once per file.
 */
export class ScanManager {
  readonly #pickRoot: PickScanRoot
  readonly #store = new ObservableState<ScannerState>(INITIAL_STATE)
  #root: ScanRoot | null = null
  #active: ActiveScan | null = null

  constructor(pickRoot: PickScanRoot) {
    this.#pickRoot = pickRoot
  }

  readonly getState = this.#store.get
  readonly subscribe = this.#store.subscribe

  /** Asks for a folder and scans it. Dismissing the request restores the previous state. */
  readonly selectAndScan = async (): Promise<void> => {
    await this.#requestThenScan(this.#pickRoot)
  }

  /** Scans the current folder again. */
  readonly rescan = async (): Promise<void> => {
    const root = this.#root
    if (!root) return
    await this.#requestThenScan(async () => {
      if (await root.ensureAccess()) return root
      throw new ScanError(
        `CipherSpan no longer has permission to read "${root.name}". Select the folder again to scan it.`,
      )
    })
  }

  /** Stops the scan at once and keeps the files found so far. */
  readonly cancel = (): void => {
    const scan = this.#active
    if (!scan) return
    scan.controller.abort()
    this.#finish(scan, 'cancelled')
  }

  /** Confirms access to the current folder, asking the user again if needed. */
  readonly ensureAccess = async (): Promise<boolean> => (await this.#root?.ensureAccess()) ?? false

  /** Cleanup operations for the folder of the current scan. */
  readonly getCleanupAccess = (): CleanupAccess | null => this.#root?.cleanup ?? null

  /** Adds hashing results to the files of the given scan. Ignored if a newer scan replaced it. */
  readonly recordHashes = (scanId: string, outcomes: ReadonlyMap<string, HashOutcome>): void => {
    const state = this.#store.get()
    if (state.progress.scanId !== scanId) return
    this.#store.set({
      ...state,
      files: state.files.map((file) => applyOutcome(file, outcomes.get(file.id))),
      // Duplicates found with the earlier hashes may no longer be right.
      history: updateScan(state.history, scanId, { duplicateGroups: null, recoverableBytes: null }),
    })
  }

  /** Notes which files need not be read. Files that were read already keep what is known. */
  readonly recordReadingPlan = (scanId: string, neededIds: ReadonlySet<string>): void => {
    const state = this.#store.get()
    if (state.progress.scanId !== scanId) return
    const files = state.files.map((file): FileNode => {
      if (file.hashStatus === 'hashed') return file
      if (!neededIds.has(file.id)) {
        if (file.hashStatus === 'unique-size') return file
        return { ...file, hashStatus: 'unique-size', hashes: null, hashFailure: null }
      }
      return file.hashStatus === 'unique-size' ? { ...file, hashStatus: 'pending' } : file
    })
    // The list stays the same object if nothing in it has changed.
    if (files.some((file, index) => file !== state.files[index])) {
      this.#store.set({ ...state, files })
    }
  }

  /** Adds duplicate totals to the summary of the given scan. */
  readonly recordDuplicates = (
    scanId: string,
    { groupCount, recoverableBytes }: Pick<DuplicateTotals, 'groupCount' | 'recoverableBytes'>,
  ): void => {
    const state = this.#store.get()
    this.#store.set({
      ...state,
      history: updateScan(state.history, scanId, { duplicateGroups: groupCount, recoverableBytes }),
    })
  }

  async #requestThenScan(getRoot: PickScanRoot): Promise<void> {
    const before = this.#store.get()
    const { status } = before.progress
    if (status === 'requesting-permission' || status === 'scanning') return

    this.#store.set({
      ...before,
      progress: { ...before.progress, status: 'requesting-permission' },
    })

    let root: ScanRoot | null
    try {
      root = await getRoot()
    } catch (error) {
      // An earlier scan's results stay valid, so its status is left alone.
      const hasResults = before.progress.scanId !== null
      this.#store.set({
        ...before,
        progress: hasResults ? before.progress : { ...before.progress, status: 'failed' },
        failureMessage: describeFailure(error),
      })
      return
    }

    if (!root) {
      this.#store.set(before)
      return
    }
    await this.#run(root)
  }

  async #run(root: ScanRoot): Promise<void> {
    const startedAt = new Date()
    const scan: ActiveScan = {
      id: crypto.randomUUID(),
      root,
      controller: new AbortController(),
      startedAt,
      startedTick: performance.now(),
      timer: setInterval(() => this.#publishProgress(scan), PUBLISH_INTERVAL_MS),
      files: [],
      issues: [],
      currentPath: root.name,
      bytes: 0,
      skipped: 0,
      errors: 0,
    }
    this.#root = root
    this.#active = scan
    this.#store.set({
      ...INITIAL_STATE,
      root: { name: root.name, grantedAt: startedAt.toISOString() },
      history: this.#store.get().history,
      progress: toProgress(scan, 'scanning'),
    })

    try {
      const { signal } = scan.controller
      for await (const event of root.scan({ scanId: scan.id, signal })) {
        // After a cancel the scan is already finished; drop anything still in flight.
        if (signal.aborted) return
        recordEvent(scan, event)
      }
      this.#finish(scan, 'completed')
    } catch (error) {
      this.#finish(scan, 'failed', describeFailure(error))
    }
  }

  #publishProgress(scan: ActiveScan): void {
    this.#store.set({ ...this.#store.get(), progress: toProgress(scan, 'scanning') })
  }

  #finish(
    scan: ActiveScan,
    status: FinishedScanStatus,
    failureMessage: string | null = null,
  ): void {
    if (this.#active !== scan) return
    this.#active = null
    clearInterval(scan.timer)

    this.#store.set({
      ...this.#store.get(),
      progress: { ...toProgress(scan, status), currentPath: null },
      files: scan.files,
      issues: scan.issues,
      failureMessage,
      history: [
        {
          id: scan.id,
          status,
          rootName: scan.root.name,
          startedAt: scan.startedAt.toISOString(),
          finishedAt: new Date().toISOString(),
          filesScanned: scan.files.length,
          bytesScanned: scan.bytes,
          duplicateGroups: null,
          recoverableBytes: null,
        },
        ...this.#store.get().history,
      ],
    })
  }
}

function updateScan(
  history: readonly ScanSummary[],
  scanId: string,
  changes: Partial<ScanSummary>,
): readonly ScanSummary[] {
  return history.map((scan) => (scan.id === scanId ? { ...scan, ...changes } : scan))
}

function applyOutcome(file: FileNode, outcome: HashOutcome | undefined): FileNode {
  switch (outcome?.status) {
    case 'hashed':
      return { ...file, hashStatus: 'hashed', hashes: outcome.hashes, hashFailure: null }
    case 'failed':
      return { ...file, hashStatus: 'failed', hashes: null, hashFailure: outcome.reason }
    case 'cancelled':
      // Hashes from an earlier session are still valid, and so is that none was needed.
      if (file.hashStatus === 'hashed' || file.hashStatus === 'unique-size') return file
      return { ...file, hashStatus: 'cancelled', hashes: null, hashFailure: null }
    case undefined:
      return file
  }
}

function recordEvent(scan: ActiveScan, event: ScanEvent): void {
  switch (event.type) {
    case 'directory':
      scan.currentPath = event.path
      return
    case 'file':
      scan.currentPath = event.file.relativePath
      scan.files.push(event.file)
      scan.bytes += event.file.sizeBytes ?? 0
      return
    case 'issue': {
      const { issue } = event
      if (issue.entry === 'file') scan.skipped += 1
      if (issue.reason !== 'unsupported-entry') scan.errors += 1
      if (scan.issues.length < MAX_ISSUE_DETAILS) scan.issues.push(issue)
    }
  }
}

function toProgress(
  scan: ActiveScan,
  status: FinishedScanStatus | 'scanning',
): ScannerState['progress'] {
  return {
    scanId: scan.id,
    status,
    startedAt: scan.startedAt.toISOString(),
    elapsedMs: performance.now() - scan.startedTick,
    currentPath: scan.currentPath,
    filesDiscovered: scan.files.length,
    bytesDiscovered: scan.bytes,
    filesSkipped: scan.skipped,
    errorCount: scan.errors,
  }
}

function describeFailure(error: unknown): string {
  return error instanceof ScanError ? error.message : UNEXPECTED_FAILURE
}
