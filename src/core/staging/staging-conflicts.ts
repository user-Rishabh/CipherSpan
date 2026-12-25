import type { PlanSource } from '@/core/staging/staging-types'
import { getStagingStatus, listCandidates } from '@/core/staging/staging-validator'
import type { StagingDecision, StagingFile, StagingGroup, StagingSession } from '@/types'

/** The part of another plan that matters here. */
export interface OtherPlans {
  source: PlanSource
  /** False until the saved plans have been read. Nothing can be ruled out before that. */
  isLoaded: boolean
  session: StagingSession | null
  otherSessions: readonly StagingSession[]
}

type StagedRole = 'kept' | 'removed'

export interface StagingConflict {
  file: StagingFile
  /** The plan in which the file is staged already. */
  source: PlanSource
  /** What that plan says about the file. */
  role: StagedRole
}

const rolesBySession = new WeakMap<StagingSession, ReadonlyMap<string, StagedRole>>()

/** What the staged groups of a plan say about their files. Sessions are never changed in place. */
function getStagedRoles(session: StagingSession): ReadonlyMap<string, StagedRole> {
  const known = rolesBySession.get(session)
  if (known) return known
  const roles = new Map<string, StagedRole>()
  for (const group of session.groups) {
    const decision = session.decisions[group.id]
    if (!decision || getStagingStatus(group, decision) !== 'staged') continue
    if (decision.retainedFileId !== null) roles.set(decision.retainedFileId, 'kept')
    for (const { id } of listCandidates(group, decision)) roles.set(id, 'removed')
  }
  rolesBySession.set(session, roles)
  return roles
}

/**
 * Finds files that a decision would stage against another plan. A file can be proposed for
 * removal by one plan only, and never while another plan relies on it as the copy to keep.
 * Otherwise two plans that are each correct could together remove every copy.
 */
export function findStagingConflicts(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  others: readonly OtherPlans[],
): readonly StagingConflict[] {
  if (!decision || decision.retainedFileId === null || decision.intent === 'excluded') return []
  const candidateIds = new Set(listCandidates(group, decision).map(({ id }) => id))
  const conflicts = new Map<string, StagingConflict>()
  for (const { source, session, otherSessions } of others) {
    for (const plan of session ? [session, ...otherSessions] : otherSessions) {
      const roles = getStagedRoles(plan)
      if (roles.size === 0) continue
      for (const file of group.files) {
        const role = roles.get(file.id)
        const isConflict =
          role !== undefined &&
          (candidateIds.has(file.id) || (file.id === decision.retainedFileId && role === 'removed'))
        if (isConflict && !conflicts.has(file.id)) conflicts.set(file.id, { file, source, role })
      }
    }
  }
  return [...conflicts.values()]
}
