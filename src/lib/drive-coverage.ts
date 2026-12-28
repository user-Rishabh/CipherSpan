import type { DriveDuplicateResult, UnverifiedReason } from '@/core/drive/drive-duplicates'
import type { DriveScanProgress } from '@/core/drive/drive-types'

/** Google Docs, shortcuts and the like have no content of their own, so they can't be copies. */
const WITHOUT_CONTENT: ReadonlySet<UnverifiedReason> = new Set([
  'google-workspace',
  'unsupported-type',
])

/** How much a check of Google Drive can say. */
export interface DriveCoverage {
  /** Files for which it is known whether they have a copy. */
  compared: number
  /** Files that may or may not have a copy, because Google's details don't tell. By file. */
  unresolved: ReadonlyMap<string, UnverifiedReason>
  /** All files that may or may not have a copy, also those that couldn't be listed. */
  uncompared: number
  withoutContent: number
  /** Only then may CipherSpan say that there are no duplicates. */
  isComplete: boolean
}

export function getDriveCoverage(
  { unverified, totals }: Pick<DriveDuplicateResult, 'unverified' | 'totals'>,
  { status, unreadableEntries }: Pick<DriveScanProgress, 'status' | 'unreadableEntries'>,
): DriveCoverage {
  const unresolved = new Map<string, UnverifiedReason>()
  for (const { file, reason } of unverified) {
    if (!WITHOUT_CONTENT.has(reason)) unresolved.set(file.id, reason)
  }
  const uncompared = unresolved.size + unreadableEntries
  return {
    compared: totals.matchedFiles + totals.notDuplicates,
    unresolved,
    uncompared,
    withoutContent: unverified.length - unresolved.size,
    isComplete: status === 'completed' && uncompared === 0,
  }
}
