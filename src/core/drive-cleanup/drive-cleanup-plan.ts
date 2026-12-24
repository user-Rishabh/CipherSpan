import { getFingerprint } from '@/core/deduplication/fingerprint'
import type {
  DriveApprovedFile,
  DriveCleanupFile,
  DriveCleanupGroup,
  DriveCleanupPlan,
} from '@/core/drive-cleanup/drive-cleanup-types'
import type { DriveDuplicateGroup, DriveDuplicateResult } from '@/core/drive/drive-duplicates'
import { getStagingStatus, listCandidates } from '@/core/staging/staging-validator'
import type { StagingSession } from '@/types'

/**
 * Lists what may be offered for the trash: candidates of validly staged groups
 * that the current detection confirms. A saved plan alone is never enough.
 */
export function buildDriveCleanupPlan(
  session: StagingSession,
  detection: DriveDuplicateResult,
  account: string,
  trashedIds: ReadonlySet<string>,
): DriveCleanupPlan | null {
  if (session.scanId !== detection.scanId) return null
  const detected = new Map(detection.groups.map((group) => [group.id, group]))
  const groups: DriveCleanupGroup[] = []
  let unavailableGroups = 0

  for (const group of session.groups) {
    const decision = session.decisions[group.id]
    if (!decision || getStagingStatus(group, decision) !== 'staged') continue
    const wanted = listCandidates(group, decision).filter(({ id }) => !trashedIds.has(id))
    if (wanted.length === 0) continue

    const current = detected.get(group.id)
    const fingerprint = getFingerprint(group)
    const isSameContent =
      current !== undefined &&
      current.sizeBytes === group.sizeBytes &&
      current.fingerprint.algorithm === fingerprint.algorithm &&
      current.fingerprint.value === fingerprint.value
    const master = isSameContent ? findFile(current, decision.retainedFileId) : null
    const candidates = isSameContent ? wanted.flatMap(({ id }) => findFile(current, id) ?? []) : []
    if (!master || trashedIds.has(master.id) || candidates.length !== wanted.length) {
      unavailableGroups += 1
      continue
    }
    groups.push({
      id: group.id,
      fingerprint,
      sizeBytes: group.sizeBytes,
      master,
      candidates,
      recommendation: group.recommendation,
      approvalKey: `${decision.stagedAt ?? ''}|${master.id}`,
    })
  }
  return { scanId: session.scanId, account, groups, unavailableGroups }
}

function findFile(group: DriveDuplicateGroup, id: string | null): DriveCleanupFile | null {
  const file = group.files.find((item) => item.id === id)
  if (file?.origin.kind !== 'google-drive') return null
  const { driveFileId, checksums, webViewLink, ownedByMe } = file.origin
  return {
    id: file.id,
    driveFileId,
    name: file.name,
    relativePath: file.relativePath,
    modifiedAt: file.modifiedAt,
    checksums,
    webViewLink,
    ownedByMe,
  }
}

/** Only the owner can move a file to the trash. */
export function isSelectable({ ownedByMe }: DriveCleanupFile): boolean {
  return ownedByMe !== false
}

export interface DriveCleanupItem {
  group: DriveCleanupGroup
  file: DriveCleanupFile
}

/** Selected files that are still offered under the same staging decision. */
export function listSelectedDriveFiles(
  plan: DriveCleanupPlan,
  selection: ReadonlyMap<string, string>,
): readonly DriveCleanupItem[] {
  return plan.groups.flatMap((group) =>
    group.candidates
      .filter((file) => isSelectable(file) && selection.get(file.id) === group.approvalKey)
      .map((file) => ({ group, file })),
  )
}

/** Finds an approved file in the plan. Null when the plan no longer supports the approval. */
export function findApprovedDriveFile(
  plan: DriveCleanupPlan | null,
  approved: DriveApprovedFile,
): DriveCleanupItem | null {
  const group = plan?.groups.find(({ id }) => id === approved.groupId)
  if (!group || group.approvalKey !== approved.approvalKey) return null
  const file = group.candidates.find(({ id }) => id === approved.id)
  return file && isSelectable(file) && file.driveFileId !== group.master.driveFileId
    ? { group, file }
    : null
}
