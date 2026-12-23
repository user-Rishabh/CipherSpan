import { matchFiles, selectEligible } from '@/core/deduplication/duplicate-matcher'
import type { DetectionResult, MatchedFiles } from '@/core/deduplication/duplicate-types'
import { calculateRecoverableBytes, calculateTotals } from '@/core/deduplication/storage-calculator'
import type { DuplicateGroup, FileNode, IsoDateString } from '@/types'

/** Runs the whole detection. Pure: the files and their hashes are left untouched. */
export function detectDuplicates(
  scanId: string,
  files: readonly FileNode[],
  detectedAt: IsoDateString,
): DetectionResult {
  const eligible = selectEligible(files)
  const groups = matchFiles(eligible).map((matched) => createGroup(scanId, matched, detectedAt))

  return {
    scanId,
    source: files,
    groups,
    totals: calculateTotals(groups, eligible.length, files.length - eligible.length),
  }
}

function createGroup(
  scanId: string,
  matched: MatchedFiles,
  detectedAt: IsoDateString,
): DuplicateGroup {
  const [first] = matched
  const { sizeBytes } = first
  const { sha256, md5 } = first.hashes
  const fileCount = matched.length

  // Identical content always has identical MD5, so a difference exposes a bad record.
  const isConsistent = matched.every((file) => file.hashes.md5 === md5)

  return {
    id: `${scanId}:${sizeBytes}:${sha256}`,
    sha256,
    sizeBytes,
    files: sortByPath(matched),
    fileCount,
    totalBytes: fileCount * sizeBytes,
    recoverableBytes: isConsistent ? calculateRecoverableBytes(fileCount, sizeBytes) : 0,
    verification: isConsistent ? 'verified' : 'inconsistent',
    detectedAt,
    recommendation: null,
    selectedMasterId: null,
  }
}

function sortByPath(files: MatchedFiles): MatchedFiles {
  const [first, second, ...rest] = files.toSorted((a, b) =>
    a.relativePath < b.relativePath ? -1 : 1,
  )
  // Sorting keeps the length, which the type system cannot see.
  return first && second ? [first, second, ...rest] : files
}
