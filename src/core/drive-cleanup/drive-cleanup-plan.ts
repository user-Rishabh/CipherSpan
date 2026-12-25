import { isEligible } from '@/core/deduplication/duplicate-matcher'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import type {
  DriveApprovedFile,
  DriveCleanupFile,
  DriveCleanupGroup,
  DriveCleanupMaster,
  DriveCleanupPlan,
} from '@/core/drive-cleanup/drive-cleanup-types'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { findStagingConflicts, type OtherPlans } from '@/core/staging/staging-conflicts'
import { getStagingStatus, listCandidates } from '@/core/staging/staging-validator'
import type { DuplicateGroup, StagingSession } from '@/types'

/** The groups that a comparison of this visit confirms. */
export interface ConfirmedGroups {
  scanId: string
  groups: readonly (DuplicateGroup & Required<Pick<DuplicateGroup, 'fingerprint'>>)[]
}

export interface PlanSection {
  source: DriveCleanupGroup['source']
  session: StagingSession
  confirmed: ConfirmedGroups
  /** Plans that can contain the same files. */
  otherPlans?: readonly OtherPlans[]
}

/**
 * Lists what may be offered for the trash: Drive candidates of validly staged groups
 * that the current detection confirms. A saved plan alone is never enough. Local files
 * can be the copy to keep, but are never offered.
 */
export function buildDriveCleanupPlan(
  { source, session, confirmed, otherPlans = [] }: PlanSection,
  scanId: string,
  account: string,
  trashedIds: ReadonlySet<string>,
): DriveCleanupPlan | null {
  if (session.scanId !== confirmed.scanId) return null
  const detected = new Map(confirmed.groups.map((group) => [group.id, group]))
  const groups: DriveCleanupGroup[] = []
  let unavailableGroups = 0

  for (const group of session.groups) {
    const decision = session.decisions[group.id]
    if (!decision || getStagingStatus(group, decision) !== 'staged') continue
    const candidateFiles = listCandidates(group, decision)
    const wanted = candidateFiles.filter(
      ({ id, sourceKind }) => sourceKind === 'google-drive' && !trashedIds.has(id),
    )
    if (wanted.length === 0) continue

    const current = detected.get(group.id)
    const fingerprint = getFingerprint(group)
    const isSameContent =
      current !== undefined &&
      current.sizeBytes === group.sizeBytes &&
      current.fingerprint.algorithm === fingerprint.algorithm &&
      current.fingerprint.value === fingerprint.value
    const master = isSameContent ? findMaster(current, decision.retainedFileId) : null
    const candidates = isSameContent ? wanted.flatMap(({ id }) => findFile(current, id) ?? []) : []
    if (
      !master ||
      trashedIds.has(master.id) ||
      candidates.length !== wanted.length ||
      // Staging prevents this already. Two tabs could still have staged at the same time.
      findStagingConflicts(group, decision, otherPlans).length > 0
    ) {
      unavailableGroups += 1
      continue
    }
    groups.push({
      id: group.id,
      source,
      fingerprint,
      sizeBytes: group.sizeBytes,
      master,
      otherLocalCopies: group.files.filter(
        ({ id, sourceKind }) => sourceKind === 'local' && id !== master.id,
      ).length,
      candidates,
      recommendation: group.recommendation,
      approvalKey: `${decision.stagedAt ?? ''}|${master.id}`,
    })
  }
  return { scanId, account, groups, unavailableGroups }
}

/** Puts the groups of several staging plans in one list. Null if there is no plan at all. */
export function mergeDriveCleanupPlans(
  plans: readonly (DriveCleanupPlan | null)[],
): DriveCleanupPlan | null {
  const [first, ...rest] = plans.filter((plan) => plan !== null)
  if (!first) return null
  return rest.reduce(
    (merged, plan) => ({
      ...merged,
      groups: [...merged.groups, ...plan.groups],
      unavailableGroups: merged.unavailableGroups + plan.unavailableGroups,
    }),
    first,
  )
}

type Files = Pick<DuplicateGroup, 'files'>

function findFile(group: Files, id: string | null): DriveCleanupFile | null {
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

function findMaster(group: Files, id: string | null): DriveCleanupMaster | null {
  const driveFile = findFile(group, id)
  if (driveFile) return { kind: 'google-drive', ...driveFile }
  const file = group.files.find((item) => item.id === id)
  if (file?.origin.kind !== 'local' || !isEligible(file)) return null
  const { name, relativePath, modifiedAt } = file
  return { kind: 'local', id: file.id, name, relativePath, modifiedAt, file }
}

/** Identifies the copy to keep in records: the Drive file ID, or the ID from the local scan. */
export function getMasterId(master: DriveCleanupMaster): string {
  return master.kind === 'google-drive' ? master.driveFileId : master.id
}

/**
 * Whether a kept local file and a Drive file are at the same place in their folders, as
 * they are when the folder is synced. Then both are one file. Only a hint, never proof.
 */
export function looksSynced(
  master: DriveCleanupMaster,
  { relativePath }: DriveCleanupFile,
  rootName: string,
): boolean {
  if (master.kind !== 'local') return false
  return (
    relativePath === `${MY_DRIVE}/${master.relativePath}` ||
    relativePath.endsWith(`/${rootName}/${master.relativePath}`)
  )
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
  return file && isSelectable(file) && file.driveFileId !== getMasterId(group.master)
    ? { group, file }
    : null
}
