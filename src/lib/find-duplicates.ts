import { isUnsettled } from '@/core/hashing/reading-plan'
import type { FileNode, HashingProgress, ScanProgress } from '@/types'

interface FindDuplicatesOptions {
  getScan: () => { scanId: string | null; files: readonly FileNode[] }
  /** Marks files that need not be read, because nothing can be a copy of them. */
  planReading: () => void
  /** Reads the contents of the others. Settles when that has finished, failed or been cancelled. */
  checkContents: (options: { again: boolean }) => Promise<void>
  getCheck: () => Pick<HashingProgress, 'scanId' | 'status'>
  /** Runs every comparison that applies to the files. */
  compare: () => Promise<void>
}

/**
 * Joins the two technical steps, reading contents and comparing them, into the one action that
 * users see. Doesn't compare if reading was stopped, or if another scan has started since.
 */
export function createFindDuplicates({
  getScan,
  planReading,
  checkContents,
  getCheck,
  compare,
}: FindDuplicatesOptions) {
  return async (again = false): Promise<void> => {
    const { scanId, files } = getScan()
    if (!scanId || files.length === 0) return
    planReading()
    const planned = getScan().files
    const isIncomplete = planned.some(isUnsettled)
    if (isIncomplete || (again && planned.some(({ hashStatus }) => hashStatus === 'hashed'))) {
      await checkContents({ again })
      const check = getCheck()
      if (check.scanId !== scanId || check.status !== 'completed') return
    }
    if (getScan().scanId === scanId) await compare()
  }
}

interface ScanThenFindOptions {
  getProgress: () => Pick<ScanProgress, 'scanId' | 'status'>
  find: () => Promise<void>
}

/**
 * Continues with finding duplicates when a scan has finished. Doesn't if the user closed the
 * folder picker or stopped the scan, or if the scan failed.
 */
export function createScanThenFind({ getProgress, find }: ScanThenFindOptions) {
  return async (scan: () => Promise<void>): Promise<void> => {
    const before = getProgress().scanId
    await scan()
    const { scanId, status } = getProgress()
    if (scanId !== null && scanId !== before && status === 'completed') await find()
  }
}
