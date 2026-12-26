import { isAtSamePlace } from '@/core/drive-cleanup/synced-folder'
import { findStagingConflicts, type OtherPlans } from '@/core/staging/staging-conflicts'
import { OPEN_DECISION } from '@/core/staging/staging-session'
import type { DecisionChange, PlanSource } from '@/core/staging/staging-types'
import {
  checkGroup,
  getStagingStatus,
  listCandidates,
  validateForStaging,
} from '@/core/staging/staging-validator'
import type {
  RecommendationConfidence,
  StagingDecision,
  StagingFile,
  StagingGroup,
  StagingSession,
} from '@/types'

/** What bulk actions have to know besides the plan itself. */
export interface ReviewContext {
  source: PlanSource
  /** Name of the scanned folder on this computer, if the plan includes one. */
  rootName: string
  /** Files that a cleanup has removed since the scan. */
  removedIds: ReadonlySet<string>
}

/** Weaker suggestions have only a slight lead, so the user should look at the files. */
const CONFIDENT: ReadonlySet<RecommendationConfidence> = new Set(['high', 'medium'])

/** Files of other people can't be removed. In a comparison, neither can those on this computer. */
export function isRemovable({ sourceKind, drive }: StagingFile, source: PlanSource): boolean {
  return sourceKind === 'google-drive' ? drive?.ownedByMe !== false : source === 'local'
}

/** Files of a group that are still there. */
function listRemaining(
  { files }: StagingGroup,
  { removedIds }: ReviewContext,
): readonly StagingFile[] {
  return files.filter(({ id }) => !removedIds.has(id))
}

/** Marked files that a cleanup can still remove. */
export function listSelectedFiles(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  { source, removedIds }: Pick<ReviewContext, 'source' | 'removedIds'>,
): readonly StagingFile[] {
  if (!decision || getStagingStatus(group, decision) !== 'staged') return []
  return listCandidates(group, decision).filter(
    (file) => !removedIds.has(file.id) && isRemovable(file, source),
  )
}

/** The suggested copy, if the suggestion is clear enough to be accepted without looking. */
export function getConfidentCopy(group: StagingGroup, context: ReviewContext): string | null {
  const { recommendation } = group
  if (!recommendation?.fileId || !CONFIDENT.has(recommendation.confidence)) return null
  const isThere = listRemaining(group, context).some(({ id }) => id === recommendation.fileId)
  return isThere && checkGroup(group).length === 0 ? recommendation.fileId : null
}

/**
 * Copies that a bulk action may mark: never the copy to keep, a file the user protected, a file
 * that can't be removed, or one that could be the synced twin of a file on this computer.
 */
function listEligible(
  group: StagingGroup,
  decision: StagingDecision,
  context: ReviewContext,
): readonly StagingFile[] {
  const remaining = listRemaining(group, context)
  if (!remaining.some(({ id }) => id === decision.retainedFileId)) return []
  const local = remaining.filter(({ sourceKind }) => sourceKind === 'local')
  return listCandidates(group, decision).filter(
    (file) =>
      remaining.includes(file) &&
      isRemovable(file, context.source) &&
      (file.sourceKind === 'local' ||
        !local.some(({ relativePath }) =>
          isAtSamePlace(relativePath, file.relativePath, context.rootName),
        )),
  )
}

/** Fills in the suggested copy. Null if the user has decided already, or has to look. */
export function acceptAdvice(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): StagingDecision | null {
  const status = getStagingStatus(group, decision)
  if (status !== 'unreviewed' && status !== 'under-review') return null
  const fileId = getConfidentCopy(group, context)
  if (fileId === null) return null
  const current = decision ?? OPEN_DECISION
  const next: StagingDecision = {
    ...current,
    retainedFileId: fileId,
    acceptedRecommendation: true,
    excludedFileIds: current.excludedFileIds.filter((id) => id !== fileId),
  }
  return listEligible(group, next, context).length > 0 ? next : null
}

/** Marks every eligible copy. All other files of the group are protected explicitly. */
export function markEligible(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): StagingDecision | null {
  const settled =
    getStagingStatus(group, decision) === 'ready'
      ? decision
      : acceptAdvice(group, decision, context)
  if (!settled) return null
  const eligible = listEligible(group, settled, context)
  return eligible.length === 0 ? null : markOnly(group, settled, eligible, context)
}

function markOnly(
  group: StagingGroup,
  decision: StagingDecision,
  marked: readonly StagingFile[],
  context: ReviewContext,
): StagingDecision {
  return {
    ...decision,
    excludedFileIds: listRemaining(group, context)
      .filter((file) => file.id !== decision.retainedFileId && !marked.includes(file))
      .map(({ id }) => id),
    intent: 'staged',
    stagedAt: new Date().toISOString(),
    groupChanged: false,
  }
}

/**
 * Marks a single copy, or takes the mark away. Uses the suggested copy as the one to keep if the
 * user has not chosen. Null if it can't be done. Taking away the last mark keeps the whole group.
 */
export function toggleFile(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  fileId: string,
  selected: boolean,
  context: ReviewContext,
): StagingDecision | null {
  const marked = listSelectedFiles(group, decision, context)
  if (!selected) {
    if (!decision || !marked.some(({ id }) => id === fileId)) return null
    const rest = marked.filter(({ id }) => id !== fileId)
    return rest.length > 0
      ? markOnly(group, decision, rest, context)
      : { ...decision, excludedFileIds: [], intent: 'excluded', stagedAt: null }
  }
  const retainedFileId = decision?.retainedFileId ?? group.recommendation?.fileId ?? null
  const remaining = listRemaining(group, context)
  const file = remaining.find(({ id }) => id === fileId)
  if (
    !file ||
    fileId === retainedFileId ||
    !isRemovable(file, context.source) ||
    !remaining.some(({ id }) => id === retainedFileId)
  ) {
    return null
  }
  const base: StagingDecision = {
    ...(decision ?? OPEN_DECISION),
    retainedFileId,
    acceptedRecommendation: decision?.retainedFileId ? decision.acceptedRecommendation : true,
  }
  return markOnly(group, base, [...marked, file], context)
}

export interface BulkResult {
  groups: number
  files: number
  /** Groups left out because another plan uses one of their files. */
  conflicts: number
}

export interface BulkChange extends BulkResult {
  changes: readonly DecisionChange[]
}

export function planBulkAccept(session: StagingSession, context: ReviewContext): BulkChange {
  const changes = session.groups.flatMap((group): DecisionChange[] => {
    const next = acceptAdvice(group, session.decisions[group.id], context)
    return next ? [[group.id, next]] : []
  })
  return { changes, groups: changes.length, files: 0, conflicts: 0 }
}

export function planBulkSelect(
  session: StagingSession,
  context: ReviewContext,
  others: readonly OtherPlans[],
): BulkChange {
  const changes: DecisionChange[] = []
  let files = 0
  let conflicts = 0
  for (const group of session.groups) {
    const next = markEligible(group, session.decisions[group.id], context)
    if (!next || validateForStaging(group, next).length > 0) continue
    if (findStagingConflicts(group, next, others).length > 0) {
      conflicts += 1
      continue
    }
    changes.push([group.id, next])
    files += listSelectedFiles(group, next, context).length
  }
  return { changes, groups: changes.length, files, conflicts }
}

/** Whether only the user can settle a group: there is no clear suggestion, or something is wrong. */
export function needsReview(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): boolean {
  if (listRemaining(group, context).length < 2) return false
  const status = getStagingStatus(group, decision)
  if (status === 'needs-attention') return true
  return (
    (status === 'unreviewed' || status === 'under-review') &&
    acceptAdvice(group, decision, context) === null
  )
}

/** Space the group can free if the user marks every copy that may go. */
export function getRecoverableBytes(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): number {
  if (decision?.intent === 'excluded' || checkGroup(group).length > 0) return 0
  const remaining = listRemaining(group, context)
  const retainedId = decision?.retainedFileId ?? group.recommendation?.fileId
  const retained = remaining.find(({ id }) => id === retainedId)
  // Without any copy to keep, a file that can't be removed is as good as a kept one.
  const removable = remaining.filter(
    (file) => file !== retained && isRemovable(file, context.source),
  )
  const copies =
    retained || removable.length < remaining.length ? removable.length : removable.length - 1
  return Math.max(0, copies) * group.sizeBytes
}

export interface ReviewTotals {
  /** Groups that still have at least two files. */
  groups: number
  /** Files beyond one in each of these groups. */
  copies: number
  recoverableBytes: number
  /** Groups whose suggestion is clear enough for the bulk actions. */
  confidentGroups: number
  /** Those of them that the user has not decided yet. */
  acceptableGroups: number
  reviewGroups: number
  filesSelected: number
  selectedBytes: number
}

export const NO_TOTALS: ReviewTotals = {
  groups: 0,
  copies: 0,
  recoverableBytes: 0,
  confidentGroups: 0,
  acceptableGroups: 0,
  reviewGroups: 0,
  filesSelected: 0,
  selectedBytes: 0,
}

export function calculateReviewTotals(
  { groups, decisions }: StagingSession,
  context: ReviewContext,
): ReviewTotals {
  const totals = { ...NO_TOTALS }
  for (const group of groups) {
    const remaining = listRemaining(group, context).length
    if (remaining < 2) continue
    const decision = decisions[group.id]
    const selected = listSelectedFiles(group, decision, context).length
    totals.groups += 1
    totals.copies += remaining - 1
    totals.recoverableBytes += getRecoverableBytes(group, decision, context)
    if (acceptAdvice(group, undefined, context)) totals.confidentGroups += 1
    if (acceptAdvice(group, decision, context)) totals.acceptableGroups += 1
    if (needsReview(group, decision, context)) totals.reviewGroups += 1
    totals.filesSelected += selected
    totals.selectedBytes += selected * group.sizeBytes
  }
  return totals
}

export function addReviewTotals(all: readonly ReviewTotals[]): ReviewTotals {
  return all.reduce(
    (sum, totals) =>
      Object.fromEntries(
        Object.entries(sum).map(([key, value]) => [key, value + totals[key as keyof ReviewTotals]]),
      ) as unknown as ReviewTotals,
    NO_TOTALS,
  )
}
