import { checkContents, getContentCheck, planReading } from '@/hooks/use-hashing'
import { detectDuplicates } from '@/hooks/use-duplicate-detection'
import { scanner } from '@/hooks/use-local-scanner'
import { findSimilarImages } from '@/hooks/use-similar-images'
import { createFindDuplicates, createScanThenFind } from '@/lib/find-duplicates'

/**
 * Runs all comparisons one after the other. They are separate services: exact copies first, then
 * pictures that look alike. If the second one is stopped or fails, the exact copies are still there.
 */
export async function compareFiles(): Promise<void> {
  const { scanId } = scanner.getState().progress
  await detectDuplicates()
  if (scanner.getState().progress.scanId === scanId) await findSimilarImages()
}

/** Best called within a click, because the browser may have to ask for permission again. */
export const findDuplicates = createFindDuplicates({
  getScan: () => {
    const { progress, files } = scanner.getState()
    return { scanId: progress.scanId, files }
  },
  planReading,
  checkContents,
  getCheck: getContentCheck,
  compare: compareFiles,
})

const scanThenFind = createScanThenFind({
  getProgress: () => scanner.getState().progress,
  find: () => findDuplicates(),
})

/** Asks for a folder, then lists its files and finds the duplicates among them. */
export const chooseAndCheckFolder = () => scanThenFind(scanner.selectAndScan)

/** Does the same for the folder that was chosen before. */
export const checkFolderAgain = () => scanThenFind(scanner.rescan)
