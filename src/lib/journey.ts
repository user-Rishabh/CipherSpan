import { listSelectedFiles } from '@/core/staging/smart-review'
import { getStagingStatus } from '@/core/staging/staging-validator'
import type { PlanSource } from '@/core/staging/staging-types'
import type { SourceFacts } from '@/lib/overview'
import type { StagingSession } from '@/types'

/** The four steps that the interface explains, in order. */
export const JOURNEY = [
  {
    id: 'connect',
    title: 'Connect your files',
    description: 'Choose a folder on this computer, or connect Google Drive.',
  },
  {
    id: 'find',
    title: 'Find duplicate files',
    description: 'CipherSpan looks inside your files to find exact copies.',
  },
  {
    id: 'review',
    title: 'Review your results',
    description: 'You choose which copy to keep.',
  },
  {
    id: 'free',
    title: 'Free up storage',
    description: 'You confirm what goes. Nothing is removed before that.',
  },
] as const

export type JourneyStepId = (typeof JOURNEY)[number]['id']

export interface PlanProgress {
  /** Groups for which the user has not finished choosing. */
  openGroups: number
  /** Copies the user has marked, and that a cleanup could still remove. */
  copiesToRemove: number
}

export function getPlanProgress(
  source: PlanSource,
  { groups, decisions }: StagingSession,
  removedIds: ReadonlySet<string>,
): PlanProgress {
  const progress: PlanProgress = { openGroups: 0, copiesToRemove: 0 }
  for (const group of groups) {
    const decision = decisions[group.id]
    const status = getStagingStatus(group, decision)
    if (status === 'staged') {
      progress.copiesToRemove += listSelectedFiles(group, decision, { source, removedIds }).length
    } else if (status !== 'excluded') {
      progress.openGroups += 1
    }
  }
  return progress
}

export type NextStep =
  | { step: 'connect'; kind: 'connect'; source: null }
  | { step: 'find'; kind: 'find' | 'scan-again' | 'scan-stopped'; source: PlanSource }
  /** No duplicates so far, but not every file could be compared. */
  | { step: 'find'; kind: 'incomplete'; source: null }
  | { step: 'review'; kind: 'review'; source: PlanSource }
  | { step: 'free'; kind: 'remove'; source: PlanSource }
  /** Everything found has been dealt with, or there was nothing to find. */
  | { step: 'free'; kind: 'done' | 'no-duplicates'; source: null }

/**
 * The one thing that helps the user most right now. Work that is nearly finished comes first.
 * `cross` describes the comparison of this computer with Google Drive, if it is up to date.
 */
export function getNextStep(sources: readonly SourceFacts[], cross: PlanProgress | null): NextStep {
  const current = sources.filter(
    ({ duplicateGroups, savedPlanDate }) => duplicateGroups !== null && savedPlanDate === null,
  )

  const toRemove = current.find(({ copiesToRemove }) => (copiesToRemove ?? 0) > 0)
  if (toRemove) return { step: 'free', kind: 'remove', source: toRemove.kind }
  if (cross && cross.copiesToRemove > 0) return { step: 'free', kind: 'remove', source: 'cross' }

  const toReview = current.find(({ openGroups }) => (openGroups ?? 0) > 0)
  if (toReview) return { step: 'review', kind: 'review', source: toReview.kind }

  const toCompare = sources.find(
    ({ filesListed, duplicateGroups, wasStopped }) =>
      // A scan can stop before it has found anything. That doesn't mean that nothing is there.
      ((filesListed ?? 0) > 0 || wasStopped) && duplicateGroups === null,
  )
  if (toCompare) {
    const kind = toCompare.wasStopped ? 'scan-stopped' : 'find'
    return { step: 'find', kind, source: toCompare.kind }
  }

  // Files may have changed since an earlier visit, so nothing is removed before a new look.
  const saved = sources.find(({ savedPlanDate }) => savedPlanDate !== null)
  if (saved) return { step: 'find', kind: 'scan-again', source: saved.kind }
  if (cross && cross.openGroups > 0) return { step: 'review', kind: 'review', source: 'cross' }

  if (current.length === 0) return { step: 'connect', kind: 'connect', source: null }
  const hasGroups = current.some(({ duplicateGroups }) => (duplicateGroups ?? 0) > 0)
  if (hasGroups) return { step: 'free', kind: 'done', source: null }
  return sources.some(({ isIncomplete }) => isIncomplete)
    ? { step: 'find', kind: 'incomplete', source: null }
    : { step: 'free', kind: 'no-duplicates', source: null }
}
