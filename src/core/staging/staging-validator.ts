import { getGroupChecks } from '@/core/deduplication/fingerprint'
import type { StagingDecision, StagingFile, StagingGroup, StagingStatus } from '@/types'

export type StagingIssue =
  | 'too-few-files'
  | 'repeated-file'
  | 'incomplete-hash'
  | 'content-mismatch'
  | 'contradictory-hashes'
  | 'group-changed'
  | 'no-retained-file'
  | 'retained-file-missing'
  | 'retained-file-excluded'
  | 'no-candidates'

/** Problems with the group itself, whatever the user decides. */
export function checkGroup(group: StagingGroup): readonly StagingIssue[] {
  const { files, verification } = group
  const { hasValidHashes, isIdentical } = getGroupChecks(group)
  const issues: StagingIssue[] = []
  if (files.length < 2) issues.push('too-few-files')
  if (new Set(files.map((file) => file.id)).size !== files.length) issues.push('repeated-file')
  if (!hasValidHashes) issues.push('incomplete-hash')
  else if (!isIdentical) issues.push('content-mismatch')
  if (verification !== 'verified') issues.push('contradictory-hashes')
  return issues
}

function checkDecision(
  group: StagingGroup,
  decision: StagingDecision | undefined,
): readonly StagingIssue[] {
  if (decision?.groupChanged) return ['group-changed']
  if (!decision || decision.retainedFileId === null) return ['no-retained-file']
  if (!group.files.some((file) => file.id === decision.retainedFileId)) {
    return ['retained-file-missing']
  }
  if (decision.excludedFileIds.includes(decision.retainedFileId)) return ['retained-file-excluded']
  return listCandidates(group, decision).length === 0 ? ['no-candidates'] : []
}

/** Everything that stops a group from being staged. Empty when it may be staged. */
export function validateForStaging(
  group: StagingGroup,
  decision: StagingDecision | undefined,
): readonly StagingIssue[] {
  return [...checkGroup(group), ...checkDecision(group, decision)]
}

/** Files that would be proposed for removal: neither kept nor excluded. */
export function listCandidates(
  group: StagingGroup,
  decision: StagingDecision,
): readonly StagingFile[] {
  if (decision.retainedFileId === null) return []
  const excluded = new Set(decision.excludedFileIds)
  return group.files.filter(
    (file) => file.id !== decision.retainedFileId && !excluded.has(file.id),
  )
}

/**
 * The status is always derived, never stored. A saved `staged` decision that no
 * longer passes validation therefore shows as needing attention.
 */
export function getStagingStatus(
  group: StagingGroup,
  decision: StagingDecision | undefined,
): StagingStatus {
  if (decision?.intent === 'excluded') return 'excluded'
  if (checkGroup(group).length > 0) return 'needs-attention'
  if (!decision) return 'unreviewed'

  const [issue] = checkDecision(group, decision)
  if (issue === 'no-retained-file' && decision.intent === 'open') return 'under-review'
  if (issue) return 'needs-attention'
  return decision.intent === 'staged' ? 'staged' : 'ready'
}
