import { isEligible } from '@/core/deduplication/duplicate-matcher'
import type { FileNode, FinishedScanStatus, ScanProgress } from '@/types'

/** How much a check of a folder on this computer can say. */
export interface LocalCoverage {
  /** Files for which it is known whether one of the others is a copy. */
  compared: number
  /** Files that were tried and couldn't be read. They may or may not have a copy. */
  failed: number
  /** Files that were not reached, because the check was stopped or is not finished. */
  notReached: number
  /** Files and folders that couldn't even be listed. A folder can hold any number of files. */
  unlisted: number
  /** All of the above that were not compared. */
  uncompared: number
  /** Whether the scan or the check ended early, so that even more may be missing. */
  isUnfinished: boolean
  /** Only then may CipherSpan say that there are no duplicates. */
  isComplete: boolean
}

export function getLocalCoverage(
  files: readonly FileNode[],
  scanStatus: FinishedScanStatus,
  { errorCount }: Pick<ScanProgress, 'errorCount'>,
): LocalCoverage {
  let compared = 0
  let failed = 0
  for (const file of files) {
    // A file with a size of its own was compared by its size.
    if (isEligible(file) || file.hashStatus === 'unique-size') compared += 1
    else if (file.hashStatus === 'failed') failed += 1
  }
  const notReached = files.length - compared - failed
  const uncompared = failed + notReached + errorCount
  const isUnfinished = scanStatus !== 'completed' || notReached > 0
  return {
    compared,
    failed,
    notReached,
    unlisted: errorCount,
    uncompared,
    isUnfinished,
    isComplete: !isUnfinished && uncompared === 0,
  }
}
