import { calculateRecoverableBytes } from '@/core/deduplication/storage-calculator'
import { getStagingStatus, listCandidates } from '@/core/staging/staging-validator'
import type {
  StagingDecision,
  StagingGroup,
  StagingSession,
  StagingStatus,
  StagingTotals,
} from '@/types'

const REVIEWED: ReadonlySet<StagingStatus> = new Set(['ready', 'staged', 'excluded'])

/** Space the group could free. Excluded files stay, so they do not count. */
export function calculatePotentialBytes(
  group: StagingGroup,
  decision: StagingDecision | undefined,
): number {
  if (group.verification !== 'verified' || decision?.intent === 'excluded') return 0
  const excludedCount = decision?.excludedFileIds.length ?? 0
  return calculateRecoverableBytes(group.files.length - excludedCount, group.sizeBytes)
}

export function calculateStagingTotals({ groups, decisions }: StagingSession): StagingTotals {
  const totals: StagingTotals = {
    groups: groups.length,
    reviewedGroups: 0,
    stagedGroups: 0,
    filesMarked: 0,
    potentialBytes: 0,
    stagedBytes: 0,
  }
  for (const group of groups) {
    const decision = decisions[group.id]
    const status = getStagingStatus(group, decision)
    if (REVIEWED.has(status)) totals.reviewedGroups += 1
    totals.potentialBytes += calculatePotentialBytes(group, decision)

    if (status === 'staged' && decision) {
      const candidates = listCandidates(group, decision).length
      totals.stagedGroups += 1
      totals.filesMarked += candidates
      totals.stagedBytes += candidates * group.sizeBytes
    }
  }
  return totals
}
