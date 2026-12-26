import { checkContents, getContentCheck } from '@/hooks/use-hashing'
import { detectDuplicates } from '@/hooks/use-duplicate-detection'
import { scanner } from '@/hooks/use-local-scanner'
import { createFindDuplicates, createScanThenFind } from '@/lib/find-duplicates'

/** Best called within a click, because the browser may have to ask for permission again. */
export const findDuplicates = createFindDuplicates({
  getScan: () => {
    const { progress, files } = scanner.getState()
    return { scanId: progress.scanId, files }
  },
  checkContents,
  getCheck: getContentCheck,
  compare: detectDuplicates,
})

const scanThenFind = createScanThenFind({
  getProgress: () => scanner.getState().progress,
  find: () => findDuplicates(),
})

/** Asks for a folder, then lists its files and finds the duplicates among them. */
export const chooseAndCheckFolder = () => scanThenFind(scanner.selectAndScan)

/** Does the same for the folder that was chosen before. */
export const checkFolderAgain = () => scanThenFind(scanner.rescan)
