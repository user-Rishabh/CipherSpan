import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import { getStagingStatus } from '@/core/staging/staging-validator'
import type {
  ManifestFile,
  ManifestGroup,
  StagingDecision,
  StagingFile,
  StagingGroup,
  StagingManifest,
  StagingSession,
} from '@/types'

export const MANIFEST_FILE_NAME = 'cipherspan-staging.json'

const NOTICE =
  'This is a cleanup plan. It does not authorize anyone or any program to delete files automatically. Exporting it did not delete, move or change any file.'

const REVALIDATION =
  'Before acting on this plan, confirm that each file still exists and that its size and SHA-256 hash still match. Do not rely on file paths or dates alone. Confirm that the retained file is intact first.'

/** Builds the plan as data. Check the result with `validateManifest` before exporting it. */
export function generateManifest(
  session: StagingSession,
  generatedAt: string,
  currentAtExport: boolean,
): StagingManifest {
  const totals = calculateStagingTotals(session)
  const groups = session.groups.flatMap((group) => {
    const decision = session.decisions[group.id]
    return decision ? [toManifestGroup(session.scanId, group, decision)] : []
  })

  return {
    schema: 'cipherspan-staging-manifest',
    schemaVersion: 2,
    documentType: 'cleanup-plan',
    authorizesDeletion: false,
    notice: NOTICE,
    generatedAt,
    scan: {
      scanId: session.scanId,
      rootName: session.rootName,
      detectedAt: session.detectedAt,
      currentAtExport,
    },
    revalidation: { required: true, instructions: REVALIDATION },
    totals: {
      groups: totals.groups,
      unreviewedGroups: totals.groups - groups.length,
      stagedGroups: totals.stagedGroups,
      removalCandidates: totals.filesMarked,
      stagedBytes: totals.stagedBytes,
    },
    groups,
  }
}

function toManifestGroup(
  scanId: string,
  group: StagingGroup,
  decision: StagingDecision,
): ManifestGroup {
  const status = getStagingStatus(group, decision)
  const isStaged = status === 'staged'
  const excludedIds = new Set(decision.excludedFileIds)
  const isWholeGroupExcluded = status === 'excluded'

  const retained = isWholeGroupExcluded
    ? undefined
    : group.files.find((file) => file.id === decision.retainedFileId)
  const rest = group.files.filter((file) => file !== retained)
  const excluded = rest.filter((file) => isWholeGroupExcluded || excludedIds.has(file.id))
  const remaining = rest.filter((file) => !excluded.includes(file)).map(toManifestFile)

  return {
    groupId: group.id,
    scanId,
    detectedAt: group.detectedAt,
    sha256: group.sha256,
    sizeBytes: group.sizeBytes,
    stagingStatus: status,
    userApproval: { approved: isStaged, approvedAt: isStaged ? decision.stagedAt : null },
    selection: {
      ...describeSelection(group, decision, retained),
      recommendation: group.recommendation,
    },
    retainedFile: retained ? toManifestFile(retained) : null,
    removalCandidates: isStaged ? remaining : [],
    excludedFiles: excluded.map(toManifestFile),
    undecidedFiles: isStaged ? [] : remaining,
  }
}

function describeSelection(
  { recommendation }: StagingGroup,
  { intent, acceptedRecommendation }: StagingDecision,
  retained: StagingFile | undefined,
): Pick<ManifestGroup['selection'], 'method' | 'reason'> {
  if (intent === 'excluded') {
    return { method: 'none', reason: 'The user excluded this group from cleanup.' }
  }
  if (!retained) {
    return { method: 'none', reason: 'The user has not selected a file to retain.' }
  }
  const isRecommended = recommendation?.fileId === retained.id
  if (acceptedRecommendation) {
    return {
      method: 'accepted-recommendation',
      reason: isRecommended
        ? 'The user accepted the recommended file.'
        : 'The user accepted an earlier recommendation, which has changed since.',
    }
  }
  if (isRecommended) {
    return { method: 'user', reason: 'The user selected the file, which is also recommended.' }
  }
  return {
    method: 'user',
    reason: recommendation?.fileId
      ? 'The user selected a different file from the recommended one.'
      : 'The user selected the file. No file was recommended.',
  }
}

function toManifestFile(file: StagingFile): ManifestFile {
  return {
    fileId: file.id,
    source: file.sourceKind,
    sourceId: file.sourceId,
    name: file.name,
    relativePath: file.relativePath,
    sizeBytes: file.sizeBytes,
    modifiedAt: file.modifiedAt,
    sha256: file.hashes.sha256,
    md5: file.hashes.md5,
  }
}
