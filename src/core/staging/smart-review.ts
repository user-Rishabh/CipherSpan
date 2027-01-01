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

/** Picks one copy to keep for verified groups without a high/medium recommendation. */
function pickFallbackCopy(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): StagingDecision | null {
  const status = getStagingStatus(group, decision)
  if (status !== 'unreviewed' && status !== 'under-review') return null
  if (checkGroup(group).length > 0) return null
  const remaining = listRemaining(group, context)
  if (remaining.length < 2) return null
  const current = decision ?? OPEN_DECISION
  const excluded = new Set(current.excludedFileIds)
  const pool = remaining.filter(({ id }) => !excluded.has(id))
  const candidates = pool.length > 0 ? pool : remaining
  const recommended = group.recommendation?.fileId
  const fileId =
    recommended && candidates.some(({ id }) => id === recommended)
      ? recommended
      : pickRetained(group, current, candidates, context)
  if (fileId === null) return null
  const next: StagingDecision = {
    ...current,
    retainedFileId: fileId,
    acceptedRecommendation: fileId === recommended,
    excludedFileIds: current.excludedFileIds.filter((id) => id !== fileId),
  }
  return listEligible(group, next, context).length > 0 ? next : null
}

/** Marks every eligible copy. All other files of the group are protected explicitly. */
export function markEligible(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
  includeTied = false,
): StagingDecision | null {
  const settled =
    getStagingStatus(group, decision) === 'ready'
      ? decision
      : (acceptAdvice(group, decision, context) ??
        (includeTied ? pickFallbackCopy(group, decision, context) : null))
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

/** The copy that stands for the group: the earlier choice, the suggestion, or the best that stays. */
function pickRetained(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  kept: readonly StagingFile[],
  { source }: ReviewContext,
): string | null {
  const isKept = (fileId: string | null | undefined) => kept.some(({ id }) => id === fileId)
  if (isKept(decision?.retainedFileId)) return decision?.retainedFileId ?? null
  if (isKept(group.recommendation?.fileId)) return group.recommendation?.fileId ?? null
  const scores = new Map(
    group.recommendation?.candidates.map(({ fileId, score }) => [fileId, score]),
  )
  const best = kept.toSorted(
    (a, b) =>
      Number(isRemovable(b, source)) - Number(isRemovable(a, source)) ||
      (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0),
  )
  return best[0]?.id ?? null
}

/** Marks a single copy. At least one other copy always stays. Null if it can't be done. */
function markFile(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  fileId: string,
  context: ReviewContext,
): StagingDecision | null {
  const remaining = listRemaining(group, context)
  const file = remaining.find(({ id }) => id === fileId)
  if (!file || !isRemovable(file, context.source)) return null
  const marked = [...listSelectedFiles(group, decision, context), file]
  const kept = remaining.filter((other) => !marked.includes(other))
  const retainedFileId = pickRetained(group, decision, kept, context)
  if (retainedFileId === null) return null
  const base: StagingDecision = {
    ...(decision ?? OPEN_DECISION),
    retainedFileId,
    acceptedRecommendation:
      decision?.retainedFileId === retainedFileId
        ? decision.acceptedRecommendation
        : retainedFileId === group.recommendation?.fileId,
  }
  return markOnly(group, base, marked, context)
}

/**
 * Keeps a single copy. As the first choice for a group, that marks its other copies. Later it only
 * takes the mark away, and without any mark left, the whole group is kept.
 */
function keepFile(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  fileId: string,
  context: ReviewContext,
): StagingDecision | null {
  if (decision?.intent === 'excluded') return null
  const marked = listSelectedFiles(group, decision, context)
  if (decision && marked.length > 0) {
    if (!marked.some(({ id }) => id === fileId)) return null
    const rest = marked.filter(({ id }) => id !== fileId)
    return rest.length > 0
      ? markOnly(group, decision, rest, context)
      : { ...decision, excludedFileIds: [], intent: 'excluded', stagedAt: null }
  }
  const current = decision ?? OPEN_DECISION
  const chosen: StagingDecision = {
    ...current,
    retainedFileId: fileId,
    acceptedRecommendation: false,
    excludedFileIds: current.excludedFileIds.filter((id) => id !== fileId),
    intent: 'open',
    groupChanged: false,
  }
  const eligible = listEligible(group, chosen, context)
  return eligible.length === 0 ? null : markOnly(group, chosen, eligible, context)
}

/** Says for one copy whether it goes or stays. Null if that can't be done. */
export function toggleFile(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  fileId: string,
  selected: boolean,
  context: ReviewContext,
): StagingDecision | null {
  return selected
    ? markFile(group, decision, fileId, context)
    : keepFile(group, decision, fileId, context)
}

/** Marks the extra copies of one group, also if the user kept the whole group before. */
export function markGroup(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): StagingDecision | null {
  const reopened: StagingDecision | undefined =
    decision?.intent === 'excluded' ? { ...decision, intent: 'open', stagedAt: null } : decision
  return markEligible(group, reopened, context)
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
  options: { includeTied?: boolean } = {},
): BulkChange {
  const changes: DecisionChange[] = []
  let files = 0
  let conflicts = 0
  for (const group of session.groups) {
    const next = markEligible(group, session.decisions[group.id], context, options.includeTied)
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
    countExtraCopies(group, decision, context) > 0 &&
    acceptAdvice(group, decision, context) === null
  )
}

/**
 * Copies that can go while one stays. Assumes the suggested copy stays if nothing is chosen, but not
 * in a comparison: there a copy on this computer always stays, so every Drive copy can go.
 */
export function countExtraCopies(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): number {
  if (checkGroup(group).length > 0) return 0
  const remaining = listRemaining(group, context)
  const suggestedId = context.source === 'cross' ? null : group.recommendation?.fileId
  const retainedId = decision?.retainedFileId ?? suggestedId
  const retained = remaining.find(({ id }) => id === retainedId)
  // Without any copy to keep, a file that can't be removed is as good as a kept one.
  const removable = remaining.filter(
    (file) => file !== retained && isRemovable(file, context.source),
  )
  const copies =
    retained || removable.length < remaining.length ? removable.length : removable.length - 1
  return Math.max(0, copies)
}

/** Space the group can free if the user marks every copy that may go. */
export function getRecoverableBytes(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  context: ReviewContext,
): number {
  if (decision?.intent === 'excluded') return 0
  return countExtraCopies(group, decision, context) * group.sizeBytes
}

export interface ReviewTotals {
  /** Groups with at least one copy that can go. */
  groups: number
  /** Copies that can go while one of each stays. */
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
    const extra = countExtraCopies(group, decision, context)
    if (extra > 0) totals.groups += 1
    totals.copies += extra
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
