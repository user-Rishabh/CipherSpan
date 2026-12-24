import { isEligible } from '@/core/deduplication/duplicate-matcher'
import type { ApprovedFile, CleanupGroup, CleanupPlan } from '@/core/cleanup/cleanup-types'
import { getStagingStatus, listCandidates } from '@/core/staging/staging-validator'
import type { FileNode, StagingFile, StagingGroup, StagingSession } from '@/types'

/**
 * Lists what may be offered for deletion: candidates of validly staged groups,
 * matched to the handles of the current scan. A plan from another scan has no
 * handles, so none of its files can be listed.
 */
export function buildCleanupPlan(
  session: StagingSession,
  files: readonly FileNode[],
  deletedIds: ReadonlySet<string>,
): CleanupPlan {
  const byId = new Map(files.map((file) => [file.id, file]))
  const groups: CleanupGroup[] = []
  let unavailableGroups = 0

  for (const group of session.groups) {
    const decision = session.decisions[group.id]
    if (!decision || getStagingStatus(group, decision) !== 'staged') continue

    const wanted = listCandidates(group, decision).filter((file) => !deletedIds.has(file.id))
    if (wanted.length === 0) continue
    const retainedFile = group.files.find((file) => file.id === decision.retainedFileId)
    const retained = retainedFile && matchToScan(retainedFile, group, session.scanId, byId)
    const candidates = wanted.flatMap(
      (file) => matchToScan(file, group, session.scanId, byId) ?? [],
    )
    if (!retained || deletedIds.has(retained.id) || candidates.length !== wanted.length) {
      unavailableGroups += 1
      continue
    }
    groups.push({
      id: group.id,
      sha256: group.sha256,
      sizeBytes: group.sizeBytes,
      retained,
      candidates,
      recommendation: group.recommendation,
      approvalKey: `${decision.stagedAt ?? ''}|${retained.id}`,
    })
  }
  return { scanId: session.scanId, rootName: session.rootName, groups, unavailableGroups }
}

/** Uses the scan's own record, and only if it agrees with the plan in every detail. */
function matchToScan(
  file: StagingFile,
  group: StagingGroup,
  scanId: string,
  byId: ReadonlyMap<string, FileNode>,
): FileNode | null {
  const node = byId.get(file.id)
  const matches =
    node !== undefined &&
    node.scanId === scanId &&
    node.relativePath === file.relativePath &&
    isEligible(node) &&
    node.hashes.sha256 === group.sha256 &&
    node.sizeBytes === group.sizeBytes
  return matches ? node : null
}

export interface CleanupItem {
  group: CleanupGroup
  file: FileNode
}

/** Selected files that are still offered under the same staging decision. */
export function listSelected(
  plan: CleanupPlan,
  selection: ReadonlyMap<string, string>,
): readonly CleanupItem[] {
  return plan.groups.flatMap((group) =>
    group.candidates
      .filter((file) => selection.get(file.id) === group.approvalKey)
      .map((file) => ({ group, file })),
  )
}

const groupIndexes = new WeakMap<CleanupPlan, ReadonlyMap<string, CleanupGroup>>()

function indexGroups(plan: CleanupPlan): ReadonlyMap<string, CleanupGroup> {
  const existing = groupIndexes.get(plan)
  if (existing) return existing
  const index = new Map(plan.groups.map((group) => [group.id, group]))
  groupIndexes.set(plan, index)
  return index
}

/** Finds an approved file in the plan. Null when the plan no longer supports the approval. */
export function findApproved(plan: CleanupPlan | null, approved: ApprovedFile): CleanupItem | null {
  const group = plan && indexGroups(plan).get(approved.groupId)
  if (!group || group.approvalKey !== approved.approvalKey) return null
  const file = group.candidates.find(({ id }) => id === approved.fileId)
  return file && file.id !== group.retained.id ? { group, file } : null
}
