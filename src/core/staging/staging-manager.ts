import { ObservableState } from '@/core/observable-state'
import { findStagingConflicts, type OtherPlans } from '@/core/staging/staging-conflicts'
import {
  markGroup,
  planBulkAccept,
  planBulkSelect,
  toggleFile,
  type BulkChange,
  type BulkResult,
  type ReviewContext,
} from '@/core/staging/smart-review'
import {
  countDecisions,
  createSession,
  findReusableDecisions,
  OPEN_DECISION,
  refreshSession,
  type StagingInput,
} from '@/core/staging/staging-session'
import type { DecisionChange, StagingState, StagingStore } from '@/core/staging/staging-types'
import { getStagingStatus, validateForStaging } from '@/core/staging/staging-validator'
import type { StagingDecision, StagingGroup, StagingSession } from '@/types'

const INITIAL_STATE: StagingState = {
  isLoaded: false,
  session: null,
  otherSessions: [],
  isPersistent: true,
}

/**
 * Owns the cleanup plans. It records decisions only: it has no access to file
 * handles and cannot change, move or delete a file.
 */
export class StagingManager {
  readonly #store: StagingStore
  readonly #getOtherPlans: () => readonly OtherPlans[]
  readonly #state = new ObservableState<StagingState>(INITIAL_STATE)
  #loading: Promise<void> | null = null
  /** Counts the owners, so that late answers for an earlier one are recognized. */
  #owners = 0

  /** `getOtherPlans` lists plans that can contain the same files. */
  constructor(store: StagingStore, getOtherPlans: () => readonly OtherPlans[] = () => []) {
    this.#store = store
    this.#getOtherPlans = getOtherPlans
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  /** Restores saved plans. Safe to call more than once. */
  readonly load = (): Promise<void> => {
    this.#loading ??= this.#restore()
    return this.#loading
  }

  /** Forgets everything in memory, for example because the owner changes. */
  readonly forget = (): void => {
    this.#owners += 1
    this.#loading = null
    this.#state.set(INITIAL_STATE)
  }

  /** Starts a plan for a detection, or updates the plan of the same scan. */
  readonly syncDetection = async (result: StagingInput, rootName: string): Promise<void> => {
    const owner = this.#owners
    await this.load()
    // The files were compared for someone who has left since.
    if (owner !== this.#owners) return
    const { session, otherSessions } = this.#state.get()
    const all = session ? [session, ...otherSessions] : otherSessions
    const existing = all.find(({ scanId }) => scanId === result.scanId)
    const rest = all.filter((other) => other !== existing)

    const otherPlans = this.#dropEmpty(rest)

    const [firstGroup] = result.groups
    if (!firstGroup) {
      if (existing) this.#persist(this.#store.deleteSession(existing.scanId))
      this.#patch({ session: null, otherSessions: otherPlans })
      return
    }
    const next = createSession(result, rootName, firstGroup.detectedAt, existing)
    this.#patch({ session: next, otherSessions: otherPlans })
    this.#persist(this.#store.saveSession(next))
  }

  /** Marks a group as being looked at. */
  readonly startReview = (groupId: string): void => {
    this.#update(groupId, (_, decision) => (decision ? undefined : OPEN_DECISION))
  }

  /** Chooses the copy to keep. A staged group has to be staged again afterwards. */
  readonly retain = (groupId: string, fileId: string): void => {
    this.#retain(groupId, fileId, false)
  }

  /**
   * Keeps the recommended copy, at the user's request. This only fills in the
   * choice: the group still has to be staged separately.
   */
  readonly acceptRecommendation = (groupId: string): void => {
    const fileId = this.#findGroup(groupId)?.recommendation?.fileId
    const decision = this.#state.get().session?.decisions[groupId]
    if (!fileId || decision?.intent === 'excluded' || decision?.retainedFileId === fileId) return
    this.#retain(groupId, fileId, true)
  }

  /** Protects one file from cleanup, or includes it again. The kept copy cannot be excluded. */
  readonly setFileExcluded = (groupId: string, fileId: string, excluded: boolean): void => {
    this.#update(groupId, (group, decision = OPEN_DECISION) => {
      const isKnown = group.files.some((file) => file.id === fileId)
      if (!isKnown || decision.retainedFileId === fileId) return undefined
      const others = decision.excludedFileIds.filter((id) => id !== fileId)
      return {
        ...decision,
        ...reopened,
        excludedFileIds: excluded ? [...others, fileId] : others,
      }
    })
  }

  /** Approves the plan for one group. Returns false, changing nothing, if it is not valid. */
  readonly stage = (groupId: string): boolean => {
    const group = this.#findGroup(groupId)
    if (!group || !this.#canStage(group)) return false
    this.#update(groupId, (_, decision) => decision && staged(decision))
    return true
  }

  readonly stageAllReady = (): void => {
    const { session } = this.#state.get()
    if (!session) return
    this.#commit(
      session.groups.flatMap((group): DecisionChange[] => {
        const decision = session.decisions[group.id]
        return decision && this.#canStage(group) ? [[group.id, staged(decision)]] : []
      }),
    )
  }

  /**
   * Keeps the suggested copy in every group with a clear suggestion. Groups that the user has
   * decided stay as they are. Like a single acceptance, it doesn't stage anything.
   */
  readonly acceptAllRecommendations = (context: ReviewContext): BulkResult =>
    this.#commitBulk((session) => planBulkAccept(session, context))

  /** Stages every eligible copy of the groups whose copy to keep is chosen or clear. */
  readonly stageAllEligible = (
    context: ReviewContext,
    options?: { includeTied?: boolean },
  ): BulkResult => {
    const others = this.#getOtherPlans()
    // Conflicts can only be ruled out once the other plans have been read.
    if (others.some(({ isLoaded }) => !isLoaded)) return { groups: 0, files: 0, conflicts: 0 }
    return this.#commitBulk((session) => planBulkSelect(session, context, others, options))
  }

  /** Withdraws approval from all groups but keeps the choices. */
  readonly unstageAll = (): void => {
    const { session } = this.#state.get()
    this.#commit(
      Object.entries(session?.decisions ?? {}).flatMap(([groupId, decision]): DecisionChange[] =>
        decision.intent === 'staged' ? [[groupId, { ...decision, ...reopened }]] : [],
      ),
    )
  }

  /** Stages a single copy, or keeps it. Returns false, changing nothing, if it can't. */
  readonly setFileStaged = (
    groupId: string,
    fileId: string,
    selected: boolean,
    context: ReviewContext,
  ): boolean =>
    this.#decide(groupId, (group, decision) =>
      toggleFile(group, decision, fileId, selected, context),
    )

  /** Stages the extra copies of one group. Returns false, changing nothing, if it can't. */
  readonly stageGroup = (groupId: string, context: ReviewContext): boolean =>
    this.#decide(groupId, (group, decision) => markGroup(group, decision, context))

  /** Withdraws approval but keeps the choices. */
  readonly unstage = (groupId: string): void => {
    this.#update(groupId, (_, decision) =>
      decision?.intent === 'staged' ? { ...decision, ...reopened } : undefined,
    )
  }

  /** Leaves a whole group out of the plan, or brings it back with its earlier choices. */
  readonly setGroupExcluded = (groupId: string, excluded: boolean): void => {
    this.#update(groupId, (_, decision = OPEN_DECISION) => ({
      ...decision,
      intent: excluded ? 'excluded' : 'open',
      stagedAt: null,
    }))
  }

  /** Forgets every choice for a group. */
  readonly reset = (groupId: string): void => {
    this.#commit([[groupId, null]])
  }

  /** Copies matching decisions from another plan. The groups still have to be staged. */
  readonly reuseDecisions = (sourceScanId: string): void => {
    const { session, otherSessions } = this.#state.get()
    const source = otherSessions.find(({ scanId }) => scanId === sourceScanId)
    if (session && source) this.#commit(findReusableDecisions(session, source))
  }

  readonly openSession = (scanId: string): void => {
    const { session, otherSessions } = this.#state.get()
    const next = otherSessions.find((other) => other.scanId === scanId)
    if (!next) return
    const rest = otherSessions.filter((other) => other !== next)
    this.#patch({ session: next, otherSessions: session ? [session, ...rest] : rest })
  }

  /** Deletes a plan. Files are not affected. */
  readonly deleteSession = (scanId: string): void => {
    const { session, otherSessions } = this.#state.get()
    this.#patch({
      session: session?.scanId === scanId ? null : session,
      otherSessions: otherSessions.filter((other) => other.scanId !== scanId),
    })
    this.#persist(this.#store.deleteSession(scanId))
  }

  async #restore(): Promise<void> {
    const owner = this.#owners
    try {
      const saved = await this.#store.load()
      if (owner !== this.#owners) return
      const [session = null, ...others] = saved.map(refreshSession)
      this.#patch({ isLoaded: true, session, otherSessions: this.#dropEmpty(others) })
    } catch {
      if (owner !== this.#owners) return
      this.#patch({ isLoaded: true, isPersistent: false })
    }
  }

  /** Deletes plans the user never worked on, and returns the others. */
  #dropEmpty(sessions: readonly StagingSession[]): readonly StagingSession[] {
    return sessions.filter((session) => {
      if (countDecisions(session) > 0) return true
      this.#persist(this.#store.deleteSession(session.scanId))
      return false
    })
  }

  #findGroup(groupId: string): StagingGroup | undefined {
    return this.#state.get().session?.groups.find((group) => group.id === groupId)
  }

  #retain(groupId: string, fileId: string, acceptedRecommendation: boolean): void {
    this.#update(groupId, (group, decision = OPEN_DECISION) => {
      if (!group.files.some((file) => file.id === fileId)) return undefined
      return {
        ...decision,
        ...reopened,
        retainedFileId: fileId,
        acceptedRecommendation,
        excludedFileIds: decision.excludedFileIds.filter((id) => id !== fileId),
      }
    })
  }

  #canStage(group: StagingGroup): boolean {
    const decision = this.#state.get().session?.decisions[group.id]
    const others = this.#getOtherPlans()
    return (
      validateForStaging(group, decision).length === 0 &&
      getStagingStatus(group, decision) === 'ready' &&
      others.every(({ isLoaded }) => isLoaded) &&
      findStagingConflicts(group, decision, others).length === 0
    )
  }

  #update(
    groupId: string,
    change: (group: StagingGroup, decision?: StagingDecision) => StagingDecision | undefined,
  ): void {
    const group = this.#findGroup(groupId)
    if (!group) return
    const next = change(group, this.#state.get().session?.decisions[groupId])
    if (next) this.#commit([[groupId, next]])
  }

  /** Applies a choice by the user. An approval has to pass the same checks as everywhere else. */
  #decide(
    groupId: string,
    change: (group: StagingGroup, decision?: StagingDecision) => StagingDecision | null,
  ): boolean {
    const group = this.#findGroup(groupId)
    const next = group && change(group, this.#state.get().session?.decisions[groupId])
    if (!next) return false
    if (next.intent === 'staged') {
      const others = this.#getOtherPlans()
      const isAllowed =
        validateForStaging(group, next).length === 0 &&
        others.every(({ isLoaded }) => isLoaded) &&
        findStagingConflicts(group, next, others).length === 0
      if (!isAllowed) return false
    }
    this.#commit([[groupId, next]])
    return true
  }

  /** All groups change together, in one write. */
  #commitBulk(plan: (session: StagingSession) => BulkChange): BulkResult {
    const { session } = this.#state.get()
    if (!session) return { groups: 0, files: 0, conflicts: 0 }
    const { changes, ...result } = plan(session)
    this.#commit(changes)
    return result
  }

  #commit(changes: readonly DecisionChange[]): void {
    const { session } = this.#state.get()
    if (!session || changes.length === 0) return

    const decisions = new Map(Object.entries(session.decisions))
    for (const [groupId, decision] of changes) {
      if (decision) decisions.set(groupId, decision)
      else decisions.delete(groupId)
    }
    const next: StagingSession = { ...session, decisions: Object.fromEntries(decisions) }
    this.#patch({ session: next })
    this.#persist(this.#store.saveDecisions(session.scanId, changes))
  }

  #patch(changes: Partial<StagingState>): void {
    this.#state.set({ ...this.#state.get(), ...changes })
  }

  /** A failed save must be visible, or the user would trust a plan that is not kept. */
  #persist(write: Promise<void>): void {
    const owner = this.#owners
    write.catch(() => {
      if (owner !== this.#owners) return
      if (this.#state.get().isPersistent) this.#patch({ isPersistent: false })
    })
  }
}

/** Any change to the choices withdraws the approval that was given for them. */
const reopened = { intent: 'open', stagedAt: null, groupChanged: false } as const

function staged(decision: StagingDecision): StagingDecision {
  return { ...decision, intent: 'staged', stagedAt: new Date().toISOString() }
}
