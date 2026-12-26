import type { FileNode, HashingProgress } from '@/types'

interface FindDuplicatesOptions {
  getScan: () => { scanId: string | null; files: readonly FileNode[] }
  /** Reads the files' contents. Settles when that has finished, failed or been cancelled. */
  checkContents: (options: { again: boolean }) => Promise<void>
  getCheck: () => Pick<HashingProgress, 'scanId' | 'status'>
  compare: () => void
}

/**
 * Joins the two technical steps, reading contents and comparing them, into the one action that
 * users see. Doesn't compare if reading was stopped, or if another scan has started since.
 */
export function createFindDuplicates({
  getScan,
  checkContents,
  getCheck,
  compare,
}: FindDuplicatesOptions) {
  return async (again = false): Promise<void> => {
    const { scanId, files } = getScan()
    if (!scanId || files.length === 0) return
    if (again || files.some(({ hashStatus }) => hashStatus !== 'hashed')) {
      await checkContents({ again })
      const check = getCheck()
      if (check.scanId !== scanId || check.status !== 'completed') return
    }
    if (getScan().scanId === scanId) compare()
  }
}
