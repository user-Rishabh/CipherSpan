import { cleanUpFile, type CleanupResult, type HashFile } from '@/core/cleanup/cleanup-executor'
import { findApproved, listSelected, type CleanupItem } from '@/core/cleanup/cleanup-plan'
import { createReport } from '@/core/cleanup/cleanup-report'
import type {
  CleanupAccess,
  CleanupApproval,
  CleanupPlan,
  CleanupState,
  CleanupStore,
} from '@/core/cleanup/cleanup-types'
import { ObservableState } from '@/core/observable-state'
import type {
  CleanupFileRecord,
  CleanupProgress,
  CleanupReport,
  CleanupSession,
  RetainedFileRecord,
} from '@/types'

const PUBLISH_INTERVAL_MS = 200

const MESSAGES = {
  noOwner: 'You are signed out, so nothing was changed. Sign in again.',
  changed: 'Your choices changed after you confirmed them. Check the files and confirm again.',
  unsupported: "This browser can't delete files safely. Use an up-to-date Chrome or Edge.",
  denied: 'Permission to change this folder was not given, so nothing was deleted.',
  audit: "This browser couldn't save a record of your activity, so nothing was deleted.",
  accessLost: 'Permission to change the folder was withdrawn, so the removal stopped.',
  auditLost: "This browser couldn't save your activity any more, so the removal stopped.",
  restore:
    'A file could not be given its own name back, so the removal stopped. Its temporary name is listed below.',
  unexpected: 'The removal stopped because of an unexpected problem.',
} as const

export interface FileHasher {
  hash: HashFile
  close: () => void
}

export interface CleanupManagerOptions {
  /** Who the records belong to. Nothing is cleaned up without an owner. */
  getOwnerId: () => string | null
  /** The plan as it is now, or null when it does not match the current scan. */
  getPlan: () => CleanupPlan | null
  getAccess: () => CleanupAccess | null
  createHasher: () => FileHasher
  store: CleanupStore
}

/** Mutable working data of the running cleanup. */
interface ActiveCleanup {
  session: CleanupSession
  records: CleanupFileRecord[]
  progress: CleanupProgress
}

const INITIAL_STATE: CleanupState = {
  status: 'idle',
  selection: new Map(),
  progress: null,
  report: null,
  pastReports: [],
  deletedIds: new Set(),
  startError: null,
}

/**
 * Deletes files the user approved, one at a time. The selection made in the
 * preview is not enough: `start` needs the final approval, and every file is
 * checked against the current plan again before it is touched.
 */
export class CleanupManager {
  readonly #options: CleanupManagerOptions
  readonly #state = new ObservableState<CleanupState>(INITIAL_STATE)
  #loading: Promise<void> | null = null
  /** Counts the owners, so that late answers for an earlier one are recognized. */
  #owners = 0
  #active: ActiveCleanup | null = null

  constructor(options: CleanupManagerOptions) {
    this.#options = options
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  /** Loads the records of earlier cleanups of the current owner. */
  readonly load = (): Promise<void> => {
    if (this.#loading) return this.#loading
    const run = this.#owners
    this.#loading = this.#options.store.load().then(
      (pastReports) => {
        // The answer to a question of the previous owner must not reach the next one.
        if (run !== this.#owners) return
        this.#patch({ pastReports, deletedIds: collectDeleted(pastReports) })
      },
      () => undefined,
    )
    return this.#loading
  }

  /** Forgets everything in memory, for example because the owner changes. */
  readonly forget = (): void => {
    if (this.#state.get().status === 'running') throw new Error('A cleanup is running')
    this.#owners += 1
    this.#loading = null
    this.#state.set(INITIAL_STATE)
  }

  /** Selects files for deletion, or removes them from the selection. Deletes nothing. */
  readonly select = (fileIds: readonly string[], selected: boolean): void => {
    const plan = this.#options.getPlan()
    if (!plan || this.#state.get().status === 'running') return
    const ids = new Set(fileIds)
    const selection = new Map(this.#state.get().selection)
    for (const { candidates, approvalKey } of plan.groups) {
      for (const { id } of candidates) {
        if (!ids.has(id)) continue
        if (selected) selection.set(id, approvalKey)
        else selection.delete(id)
      }
    }
    this.#patch({ selection, startError: null })
  }

  /** What the final confirmation must show. Null when nothing is selected. */
  readonly prepareApproval = (): Omit<CleanupApproval, 'approvedAt'> | null => {
    const plan = this.#options.getPlan()
    const items = plan ? listSelected(plan, this.#state.get().selection) : []
    if (!plan || items.length === 0) return null
    return {
      scanId: plan.scanId,
      files: items.map(({ group, file }) => ({
        groupId: group.id,
        fileId: file.id,
        approvalKey: group.approvalKey,
      })),
      totalBytes: items.reduce((total, { group }) => total + group.sizeBytes, 0),
    }
  }

  /** Runs the cleanup for a final approval. Must follow the user's click directly. */
  readonly start = async (approval: CleanupApproval): Promise<void> => {
    if (this.#state.get().status === 'running') return
    const plan = this.#options.getPlan()
    const access = this.#options.getAccess()
    const ownerId = this.#options.getOwnerId()
    if (ownerId === null) {
      this.#patch({ startError: MESSAGES.noOwner })
      return
    }

    // The approval must fit the plan exactly, and name every file once.
    const isUnique =
      new Set(approval.files.map(({ fileId }) => fileId)).size === approval.files.length
    const items = approval.files.flatMap((file) => findApproved(plan, file) ?? [])
    if (
      !plan ||
      !access ||
      plan.scanId !== approval.scanId ||
      !isUnique ||
      items.length === 0 ||
      items.length !== approval.files.length
    ) {
      this.#patch({ startError: MESSAGES.changed })
      return
    }
    if (!access.getSupport().supported) {
      this.#patch({ startError: MESSAGES.unsupported })
      return
    }

    // The approval is used up, whatever happens next.
    this.#patch({
      status: 'running',
      selection: new Map(),
      report: null,
      startError: null,
      progress: createProgress(items.length),
    })

    if (!(await access.requestAccess().catch(() => false))) {
      this.#patch({ status: 'idle', progress: null, startError: MESSAGES.denied })
      return
    }

    const active: ActiveCleanup = {
      session: createSession(ownerId, plan, approval, items),
      records: items.map(createRecord),
      progress: createProgress(items.length),
    }
    try {
      await this.#options.store.saveSession(active.session)
      await this.#options.store.saveFiles(active.session.sessionId, active.records)
    } catch {
      this.#patch({ status: 'idle', progress: null, startError: MESSAGES.audit })
      return
    }
    await this.#run(active, approval, items, access)
  }

  /** Stops before the next file. An operation on a file is never interrupted. */
  readonly cancel = (): void => {
    if (!this.#active) return
    this.#active.progress.isCancelling = true
    this.#publish(this.#active)
  }

  /** Leaves the result and returns to the preview. */
  readonly dismissReport = (): void => {
    if (this.#state.get().status === 'finished') this.#patch({ status: 'idle', report: null })
  }

  /** Removes the record of an earlier cleanup. */
  readonly deleteReport = async (sessionId: string): Promise<void> => {
    if (!this.#state.get().pastReports.some((report) => report.sessionId === sessionId)) return
    await this.#options.store.deleteSession(sessionId)
    const { pastReports } = this.#state.get()
    this.#patch({ pastReports: pastReports.filter((report) => report.sessionId !== sessionId) })
  }

  async #run(
    active: ActiveCleanup,
    approval: CleanupApproval,
    items: readonly CleanupItem[],
    access: CleanupAccess,
  ): Promise<void> {
    this.#active = active
    const timer = setInterval(() => this.#publish(active), PUBLISH_INTERVAL_MS)
    const hasher = this.#options.createHasher()
    let stopMessage: string | null = null

    try {
      for (const [index, item] of items.entries()) {
        if (active.progress.isCancelling) break
        if (!(await access.hasAccess())) {
          stopMessage = MESSAGES.accessLost
          break
        }
        const approved = approval.files[index]
        const result = await this.#process(active, index, item, access, hasher, () =>
          Boolean(approved && findApproved(this.#options.getPlan(), approved)),
        )
        if (result.outcome === 'cancelled') break
        if (result.outcome === 'failed' && result.reason === 'restore-failed') {
          stopMessage = MESSAGES.restore
          break
        }
      }
    } catch (error) {
      stopMessage = error instanceof AuditError ? MESSAGES.auditLost : MESSAGES.unexpected
    } finally {
      clearInterval(timer)
      hasher.close()
    }
    await this.#finish(active, stopMessage)
  }

  async #process(
    active: ActiveCleanup,
    index: number,
    item: CleanupItem,
    access: CleanupAccess,
    hasher: FileHasher,
    isApproved: () => boolean,
  ): Promise<CleanupResult> {
    const { progress } = active
    progress.currentPath = item.file.relativePath
    progress.step = 'verifying'

    const result = await cleanUpFile(item, {
      access,
      hashFile: hasher.hash,
      isApproved,
      isCancelled: () => progress.isCancelling,
      onVerified: () => {
        progress.verified += 1
        progress.step = 'deleting'
      },
      // If the page dies now, this record tells the user which name to look for.
      beforeDelete: (temporaryName) =>
        this.#record(active, index, { outcome: 'interrupted', temporaryName }),
    })
    if (result.outcome === 'cancelled') return result

    progress[result.outcome] += 1
    const isDeleted = result.outcome === 'deleted'
    if (isDeleted) {
      this.#patch({ deletedIds: new Set([...this.#state.get().deletedIds, item.file.id]) })
    }
    await this.#record(active, index, {
      outcome: result.outcome,
      reason: isDeleted ? null : result.reason,
      temporaryName: isDeleted ? null : (result.temporaryName ?? null),
      finishedAt: new Date().toISOString(),
    })
    return result
  }

  async #record(
    { records, session }: ActiveCleanup,
    index: number,
    changes: Partial<CleanupFileRecord>,
  ): Promise<void> {
    const record = records[index]
    if (!record) throw new AuditError()
    const next = { ...record, ...changes }
    records[index] = next
    try {
      await this.#options.store.saveFiles(session.sessionId, [next])
    } catch (error) {
      // A record that was never saved must not claim that a deletion had begun.
      if (changes.outcome === 'interrupted') records[index] = record
      throw new AuditError(undefined, { cause: error })
    }
  }

  async #finish(active: ActiveCleanup, stopMessage: string | null): Promise<void> {
    const isIncomplete = active.records.some(({ outcome }) => outcome === 'not-processed')
    const session: CleanupSession = {
      ...active.session,
      status: stopMessage ? 'stopped' : isIncomplete ? 'cancelled' : 'completed',
      stopMessage,
      finishedAt: new Date().toISOString(),
    }
    await this.#options.store.saveSession(session).catch(() => undefined)

    const report = createReport(session, active.records)
    this.#active = null
    this.#patch({
      status: 'finished',
      progress: null,
      report,
      pastReports: [report, ...this.#state.get().pastReports],
    })
  }

  #publish({ progress }: ActiveCleanup): void {
    this.#patch({ progress: { ...progress } })
  }

  #patch(changes: Partial<CleanupState>): void {
    this.#state.set({ ...this.#state.get(), ...changes })
  }
}

class AuditError extends Error {}

function collectDeleted(reports: readonly CleanupReport[]): ReadonlySet<string> {
  return new Set(
    reports.flatMap(({ files }) =>
      files.filter(({ outcome }) => outcome === 'deleted').map(({ fileId }) => fileId),
    ),
  )
}

function createProgress(total: number): CleanupProgress {
  return {
    total,
    verified: 0,
    deleted: 0,
    skipped: 0,
    failed: 0,
    currentPath: null,
    step: 'preparing',
    isCancelling: false,
  }
}

function createSession(
  ownerId: string,
  plan: CleanupPlan,
  approval: CleanupApproval,
  items: readonly CleanupItem[],
): CleanupSession {
  const retained = new Map<string, RetainedFileRecord>(
    items.map(({ group }) => [
      group.id,
      {
        groupId: group.id,
        fileId: group.retained.id,
        relativePath: group.retained.relativePath,
        sizeBytes: group.sizeBytes,
        sha256: group.sha256,
      },
    ]),
  )
  return {
    ownerId,
    sessionId: crypto.randomUUID(),
    scanId: plan.scanId,
    rootName: plan.rootName,
    status: 'running',
    stopMessage: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    approval: {
      approvedAt: approval.approvedAt,
      fileCount: items.length,
      totalBytes: approval.totalBytes,
    },
    retainedFiles: [...retained.values()],
  }
}

function createRecord({ group, file }: CleanupItem, order: number): CleanupFileRecord {
  return {
    fileId: file.id,
    groupId: group.id,
    order,
    name: file.name,
    relativePath: file.relativePath,
    sizeBytes: group.sizeBytes,
    sha256: group.sha256,
    retainedPath: group.retained.relativePath,
    outcome: 'not-processed',
    reason: null,
    temporaryName: null,
    finishedAt: null,
  }
}
