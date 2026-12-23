import type { DetectionResult } from '@/core/deduplication/duplicate-types'
import { recommendMaster } from '@/core/intelligence/master-recommender'
import type {
  DuplicateGroup,
  FileNode,
  StagingDecision,
  StagingFile,
  StagingGroup,
  StagingSession,
} from '@/types'

export const OPEN_DECISION: StagingDecision = {
  retainedFileId: null,
  acceptedRecommendation: false,
  excludedFileIds: [],
  intent: 'open',
  stagedAt: null,
  groupChanged: false,
}

/** Whether the user chose anything, as opposed to only having opened the group. */
export function isMeaningful(decision: StagingDecision | undefined): boolean {
  return (
    decision !== undefined &&
    (decision.retainedFileId !== null ||
      decision.excludedFileIds.length > 0 ||
      decision.intent !== 'open' ||
      decision.groupChanged)
  )
}

export function countDecisions({ decisions }: StagingSession): number {
  return Object.values(decisions).filter(isMeaningful).length
}

/**
 * Creates the plan for a detection. When the same scan was compared before, its
 * decisions are kept for groups with exactly the same files.
 */
export function createSession(
  result: DetectionResult,
  rootName: string,
  detectedAt: string,
  existing: StagingSession | undefined,
): StagingSession {
  const groups = result.groups.map(toStagingGroup)
  return {
    schemaVersion: 1,
    scanId: result.scanId,
    rootName,
    detectedAt,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    groups,
    decisions: existing ? keepDecisions(existing, groups) : {},
  }
}

/**
 * Brings a saved plan up to date with the current rules. Recommendations are
 * recalculated, while the user's decisions are carried over as they are.
 */
export function refreshSession(session: StagingSession): StagingSession {
  return {
    ...session,
    groups: session.groups.map((group) => ({ ...group, recommendation: recommendMaster(group) })),
    // Plans saved by earlier versions lack the newer fields.
    decisions: Object.fromEntries(
      Object.entries(session.decisions).map(([groupId, decision]) => [
        groupId,
        { ...OPEN_DECISION, ...decision },
      ]),
    ),
  }
}

function keepDecisions(
  existing: StagingSession,
  groups: readonly StagingGroup[],
): Record<string, StagingDecision> {
  const earlier = new Map(existing.groups.map((group) => [group.id, group]))
  const decisions: Record<string, StagingDecision> = {}
  for (const group of groups) {
    const decision = existing.decisions[group.id]
    const before = earlier.get(group.id)
    if (!decision || !before) continue
    if (hasSameFiles(before, group)) {
      decisions[group.id] = decision
    } else if (isMeaningful(decision)) {
      // Never let an earlier approval extend to files the user has not seen.
      decisions[group.id] = { ...OPEN_DECISION, groupChanged: true }
    }
  }
  return decisions
}

/**
 * Finds decisions of another plan that fit this one: same content, and the same
 * paths. Staged groups come back unstaged, because the files were scanned again
 * and need a fresh approval.
 */
export function findReusableDecisions(
  session: StagingSession,
  source: StagingSession,
): readonly (readonly [groupId: string, decision: StagingDecision])[] {
  const byContent = new Map(source.groups.map((group) => [contentKey(group), group]))
  return session.groups.flatMap((group) => {
    const match = byContent.get(contentKey(group))
    const decision = match && source.decisions[match.id]
    if (!match || !decision || decision.groupChanged || !isMeaningful(decision)) return []
    if (isMeaningful(session.decisions[group.id]) || !hasSameFiles(match, group)) return []

    const newIds = new Map(group.files.map((file) => [file.relativePath, file.id]))
    const translate = (oldId: string) => {
      const file = match.files.find(({ id }) => id === oldId)
      return file ? (newIds.get(file.relativePath) ?? null) : null
    }
    return [
      [
        group.id,
        {
          ...OPEN_DECISION,
          retainedFileId: decision.retainedFileId && translate(decision.retainedFileId),
          acceptedRecommendation: decision.acceptedRecommendation,
          excludedFileIds: decision.excludedFileIds.flatMap((id) => translate(id) ?? []),
          intent: decision.intent === 'excluded' ? 'excluded' : 'open',
        },
      ] as const,
    ]
  })
}

function contentKey({ sha256, sizeBytes }: StagingGroup): string {
  return `${sizeBytes}:${sha256}`
}

function hasSameFiles(a: StagingGroup, b: StagingGroup): boolean {
  if (a.files.length !== b.files.length) return false
  const paths = new Set(a.files.map((file) => file.relativePath))
  return b.files.every((file) => paths.has(file.relativePath))
}

function toStagingGroup(group: DuplicateGroup): StagingGroup {
  const { id, sha256, sizeBytes, verification, detectedAt } = group
  const files = group.files.map(toStagingFile)
  return {
    id,
    sha256,
    sizeBytes,
    files,
    verification,
    detectedAt,
    recommendation: recommendMaster({ files, sha256, sizeBytes, verification }),
  }
}

function toStagingFile(file: FileNode): StagingFile {
  return {
    id: file.id,
    sourceId: file.sourceId,
    sourceKind: file.origin.kind,
    name: file.name,
    relativePath: file.relativePath,
    // Missing details become values that fail validation instead of passing unnoticed.
    sizeBytes: file.sizeBytes ?? -1,
    modifiedAt: file.modifiedAt,
    hashes: file.hashes ?? { md5: '', sha256: '' },
  }
}
