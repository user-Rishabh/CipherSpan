import type { DuplicateGroup, DuplicateTotals } from '@/types'

/** Space freed if one of `fileCount` identical files is kept and the others are removed. */
export function calculateRecoverableBytes(fileCount: number, sizeBytes: number): number {
  return Math.max(0, fileCount - 1) * sizeBytes
}

export function calculateTotals(
  groups: readonly DuplicateGroup[],
  filesAnalyzed: number,
  filesExcluded: number,
): DuplicateTotals {
  const duplicateFiles = sum(groups, (group) => group.fileCount)
  return {
    filesAnalyzed,
    filesExcluded,
    groupCount: groups.length,
    duplicateFiles,
    uniqueFiles: filesAnalyzed - duplicateFiles,
    recoverableBytes: sum(groups, (group) => group.recoverableBytes),
  }
}

function sum(
  groups: readonly DuplicateGroup[],
  getValue: (group: DuplicateGroup) => number,
): number {
  return groups.reduce((total, group) => total + getValue(group), 0)
}
