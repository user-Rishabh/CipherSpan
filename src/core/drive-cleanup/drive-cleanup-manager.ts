import {
  trashDriveFile,
  type DriveCleanupContext,
  type DriveCleanupResult,
} from '@/core/drive-cleanup/drive-cleanup-executor'
import {
  findApprovedDriveFile,
  getMasterId,
  isSelectable,
  listSelectedDriveFiles,
  type DriveCleanupItem,
} from '@/core/drive-cleanup/drive-cleanup-plan'
import { createDriveReport } from '@/core/drive-cleanup/drive-cleanup-report'
import type {
  DriveApprovedFile,
  DriveCleanupApproval,
  DriveCleanupPlan,
  DriveCleanupState,
  DriveCleanupStore,
  DriveTrashAccess,
} from '@/core/drive-cleanup/drive-cleanup-types'
import type { LocalMasterVerifier } from '@/core/drive-cleanup/local-master-verifier'
import { ObservableState } from '@/core/observable-state'
import type {
  DriveCleanupFileRecord,
  DriveCleanupReason,
  DriveCleanupReport,
  DriveCleanupSession,
  DriveMasterRecord,
} from '@/types'

/** Groups handled at the same time. The files of one group always follow each other. */
export const CLEANUP_CONCURRENCY = 3

const MESSAGES = {
  noOwner: 'You are signed out, so nothing was changed. Sign in again.',
  changed: 'The plan changed after you confirmed it. Check the files and confirm again.',
  noAccess: 'Cleanup access to Google Drive is not on, so nothing was moved. Turn it on first.',
  busy: 'Another tab is cleaning up Google Drive. Wait until it has finished.',
  audit: "The cleanup record couldn't be saved in this browser, so nothing was moved.",
  auditLost: "The cleanup record couldn't be saved any more, so the cleanup stopped.",
  unexpected: 'The cleanup stopped because of an unexpected problem.',
} as const

/** Problems that would stop every other file as well. */
const STOPPING: Partial<Record<DriveCleanupReason, string>> = {
  'sign-in-expired': 'Cleanup access expired or was withdrawn, so the cleanup stopped.',
  'api-disabled': 'The Google Drive API is turned off for this app, so the cleanup stopped.',
  'rate-limited': 'Google is limiting requests, so the cleanup stopped. Try again later.',
  network: "Google Drive couldn't be reached, so the cleanup stopped.",
}

export interface DriveCleanupManagerOptions {
  /** Who the records belong to. Nothing is cleaned up without an owner. */
  getOwnerId: () => string | null
  /** The plan as it is now, or null when it does not match the current scan. */
  getPlan: () => DriveCleanupPlan | null
  /** Null unless the user has turned on cleanup for the account of the plan. */
  getAccess: () => DriveTrashAccess | null
  /** Creates the check for copies to keep on this computer, once for each cleanup. */
  createLocalVerifier: () => LocalMasterVerifier
  store: DriveCleanupStore
  /** Runs the task unless another tab is running one. Returns false in that case. */
  runExclusively: (task: () => Promise<void>) => Promise<boolean>
}

/** Mutable working data of the running cleanup. */
interface ActiveCleanup {
  session: DriveCleanupSession
  records: DriveCleanupFileRecord[]
  current: Set<string>
  controller: AbortController
  stopMessage: string | null
}

type Services = Pick<DriveCleanupContext, 'access' | 'localMasters'>

interface Task {
  index: number
  item: DriveCleanupItem
  approved: DriveApprovedFile
}

const INITIAL_STATE: DriveCleanupState = {
  status: 'idle',
  selection: new Map(),
  progress: null,
  report: null,
  pastReports: [],
  trashedIds: new Set(),
  startError: null,
}

/**
 * Moves files the user approved to the Google Drive trash. The selection in the
 * preview is not enough: `start` needs the final approval, and every file is checked
 * against the current plan and its latest state before it is touched.
 */
export class DriveCleanupManager {
  readonly #options: DriveCleanupManagerOptions
  readonly #state = new ObservableState<DriveCleanupState>(INITIAL_STATE)
  #loading: Promise<void> | null = null
  /** Counts the owners, so that late answers for an earlier one are recognized. */
  #owners = 0
  #active: ActiveCleanup | null = null

  constructor(options: DriveCleanupManagerOptions) {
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
        this.#patch({ pastReports, trashedIds: collectTrashed(pastReports) })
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

  /** Selects files, or removes them from the selection. Changes nothing in Drive. */
  readonly select = (ids: readonly string[], selected: boolean): void => {
    const plan = this.#options.getPlan()
    if (!plan || this.#state.get().status === 'running') return
    const wanted = new Set(ids)
    const selection = new Map(this.#state.get().selection)
    for (const { candidates, approvalKey } of plan.groups) {
      for (const file of candidates) {
        if (!wanted.has(file.id)) continue
        if (selected && isSelectable(file)) selection.set(file.id, approvalKey)
        else selection.delete(file.id)
      }
    }
    this.#patch({ selection, startError: null })
  }

  /** What the final confirmation must cover. Null when nothing is selected. */
  readonly prepareApproval = (): Omit<DriveCleanupApproval, 'approvedAt'> | null => {
    const plan = this.#options.getPlan()
    const items = plan ? listSelectedDriveFiles(plan, this.#state.get().selection) : []
    if (!plan || items.length === 0) return null
    return {
      scanId: plan.scanId,
      files: items.map(({ group, file }) => ({
        groupId: group.id,
        id: file.id,
        approvalKey: group.approvalKey,
      })),
      totalBytes: items.reduce((total, { group }) => total + group.sizeBytes, 0),
    }
  }

  /** Runs the cleanup for a final approval. */
  readonly start = async (approval: DriveCleanupApproval): Promise<void> => {
    if (this.#state.get().status === 'running') return
    const plan = this.#options.getPlan()
    const access = this.#options.getAccess()
    const ownerId = this.#options.getOwnerId()
    if (ownerId === null) {
      this.#patch({ startError: MESSAGES.noOwner })
      return
    }
    const tasks = matchApproval(plan, approval)
    if (!plan || !tasks) {
      this.#patch({ startError: MESSAGES.changed })
      return
    }
    if (!access) {
      this.#patch({ startError: MESSAGES.noAccess })
      return
    }

    const active: ActiveCleanup = {
      session: createSession(ownerId, plan, approval, tasks),
      records: tasks.map(createRecord),
      current: new Set(),
      controller: new AbortController(),
      stopMessage: null,
    }
    // The approval is used up, whatever happens next.
    this.#active = active
    this.#patch({ status: 'running', selection: new Map(), report: null, startError: null })
    this.#publish(active)

    let startError: string | null = null
    const hasRun = await this.#options
      .runExclusively(async () => {
        try {
          await this.#options.store.saveSession(active.session)
          await this.#options.store.saveFiles(active.session.sessionId, active.records)
        } catch {
          startError = MESSAGES.audit
          return
        }
        const localMasters = this.#options.createLocalVerifier()
        try {
          await this.#run(active, tasks, { access, localMasters })
        } finally {
          localMasters.close()
        }
        await this.#finish(active)
      })
      .catch(() => false)
    if (!hasRun) startError ??= MESSAGES.busy
    if (startError) {
      this.#active = null
      this.#patch({ status: 'idle', progress: null, startError })
    }
  }

  /** Stops before the next file. A request that changes a file is never interrupted. */
  readonly cancel = (): void => {
    if (!this.#active) return
    this.#active.controller.abort()
    this.#publish(this.#active)
  }

  /** Leaves the result and returns to the preview. */
  readonly dismissReport = (): void => {
    if (this.#state.get().status === 'finished') this.#patch({ status: 'idle', report: null })
  }

  /** Removes the record of an earlier cleanup. Files are not affected. */
  readonly deleteReport = async (sessionId: string): Promise<void> => {
    if (!this.#state.get().pastReports.some((report) => report.sessionId === sessionId)) return
    await this.#options.store.deleteSession(sessionId)
    const { pastReports } = this.#state.get()
    this.#patch({ pastReports: pastReports.filter((report) => report.sessionId !== sessionId) })
  }

  async #run(active: ActiveCleanup, tasks: readonly Task[], services: Services): Promise<void> {
    const byGroup = new Map<string, Task[]>()
    for (const task of tasks) {
      const { id } = task.item.group
      byGroup.set(id, [...(byGroup.get(id) ?? []), task])
    }
    const queue = [...byGroup.values()]
    const mayContinue = () => !active.controller.signal.aborted && active.stopMessage === null
    const work = async () => {
      for (let group = queue.shift(); group && mayContinue(); group = queue.shift()) {
        for (const task of group) {
          if (!mayContinue()) break
          await this.#process(active, task, services)
        }
      }
    }
    const lanes = Array.from({ length: CLEANUP_CONCURRENCY }, () =>
      work().catch((error: unknown) => {
        active.stopMessage ??=
          error instanceof AuditError ? MESSAGES.auditLost : MESSAGES.unexpected
      }),
    )
    await Promise.all(lanes)
  }

  async #process(
    active: ActiveCleanup,
    { index, item, approved }: Task,
    services: Services,
  ): Promise<void> {
    const { relativePath, id } = item.file
    active.current.add(relativePath)
    this.#publish(active)
    let result: DriveCleanupResult
    try {
      result = await trashDriveFile(item, {
        ...services,
        signal: active.controller.signal,
        isApproved: () => findApprovedDriveFile(this.#options.getPlan(), approved) !== null,
        // If the page dies now, this record tells the user to look the file up.
        beforeTrash: (attempts) => this.#record(active, index, { outcome: 'unknown', attempts }),
      })
    } finally {
      active.current.delete(relativePath)
    }

    const { outcome, attempts } = result
    if (outcome === 'trashed' || outcome === 'unknown') {
      this.#patch({ trashedIds: new Set([...this.#state.get().trashedIds, id]) })
    }
    if (outcome === 'cancelled') {
      // An earlier attempt may have left a record that says the result is unknown.
      if (attempts > 0) await this.#record(active, index, { outcome: 'not-processed', attempts })
      return
    }
    const reason = outcome === 'trashed' ? null : result.reason
    if (reason && outcome !== 'skipped') active.stopMessage ??= STOPPING[reason] ?? null
    await this.#record(active, index, {
      outcome,
      reason,
      attempts,
      finishedAt: new Date().toISOString(),
    })
    this.#publish(active)
  }

  async #record(
    { records, session }: ActiveCleanup,
    index: number,
    changes: Partial<DriveCleanupFileRecord>,
  ): Promise<void> {
    const record = records[index]
    if (!record) throw new AuditError()
    const next = { ...record, ...changes }
    records[index] = next
    try {
      await this.#options.store.saveFiles(session.sessionId, [next])
    } catch (error) {
      // A record that was never saved must not claim that a request was sent.
      if (changes.outcome === 'unknown' && !changes.finishedAt) records[index] = record
      throw new AuditError(undefined, { cause: error })
    }
  }

  async #finish(active: ActiveCleanup): Promise<void> {
    const { records, stopMessage } = active
    const isIncomplete = records.some(({ outcome }) => outcome === 'not-processed')
    const session: DriveCleanupSession = {
      ...active.session,
      status: stopMessage ? 'stopped' : isIncomplete ? 'cancelled' : 'completed',
      stopMessage,
      finishedAt: new Date().toISOString(),
    }
    await this.#options.store.saveSession(session).catch(() => undefined)

    const report = createDriveReport(session, records)
    this.#active = null
    this.#patch({
      status: 'finished',
      progress: null,
      report,
      pastReports: [report, ...this.#state.get().pastReports],
    })
  }

  #publish({ records, current, controller }: ActiveCleanup): void {
    const count = (outcome: DriveCleanupFileRecord['outcome']) =>
      records.filter((record) => record.outcome === outcome && record.finishedAt).length
    this.#patch({
      progress: {
        total: records.length,
        trashed: count('trashed'),
        skipped: count('skipped'),
        failed: count('failed') + count('unknown'),
        current: [...current],
        isCancelling: controller.signal.aborted,
      },
    })
  }

  #patch(changes: Partial<DriveCleanupState>): void {
    this.#state.set({ ...this.#state.get(), ...changes })
  }
}

class AuditError extends Error {}

/** The approval must fit the plan exactly, and name every file once. */
function matchApproval(
  plan: DriveCleanupPlan | null,
  approval: DriveCleanupApproval,
): readonly Task[] | null {
  const { files, scanId } = approval
  if (!plan || plan.scanId !== scanId || files.length === 0) return null
  if (new Set(files.map(({ id }) => id)).size !== files.length) return null
  const tasks = files.flatMap((approved, index) => {
    const item = findApprovedDriveFile(plan, approved)
    return item ? [{ index, item, approved }] : []
  })
  return tasks.length === files.length ? tasks : null
}

function collectTrashed(reports: readonly DriveCleanupReport[]): ReadonlySet<string> {
  return new Set(
    reports.flatMap(({ files }) =>
      files
        .filter(({ outcome }) => outcome === 'trashed' || outcome === 'unknown')
        .map(({ scanFileId }) => scanFileId),
    ),
  )
}

function createSession(
  ownerId: string,
  plan: DriveCleanupPlan,
  approval: DriveCleanupApproval,
  tasks: readonly Task[],
): DriveCleanupSession {
  const masters = new Map<string, DriveMasterRecord>(
    tasks.map(({ item: { group } }) => [
      group.id,
      {
        groupId: group.id,
        fileId: getMasterId(group.master),
        source: group.master.kind,
        name: group.master.name,
        relativePath: group.master.relativePath,
        sizeBytes: group.sizeBytes,
        fingerprint: group.fingerprint,
      },
    ]),
  )
  return {
    ownerId,
    sessionId: crypto.randomUUID(),
    scanId: plan.scanId,
    account: plan.account,
    status: 'running',
    stopMessage: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    approval: {
      approvedAt: approval.approvedAt,
      fileCount: tasks.length,
      totalBytes: tasks.reduce((total, { item }) => total + item.group.sizeBytes, 0),
    },
    masters: [...masters.values()],
  }
}

function createRecord({ item: { group, file } }: Task, order: number): DriveCleanupFileRecord {
  return {
    fileId: file.driveFileId,
    scanFileId: file.id,
    groupId: group.id,
    order,
    name: file.name,
    relativePath: file.relativePath,
    sizeBytes: group.sizeBytes,
    fingerprint: group.fingerprint,
    masterFileId: getMasterId(group.master),
    masterSource: group.master.kind,
    masterPath: group.master.relativePath,
    outcome: 'not-processed',
    reason: null,
    attempts: 0,
    finishedAt: null,
  }
}
