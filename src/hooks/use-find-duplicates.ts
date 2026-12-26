import { checkContents, getContentCheck } from '@/hooks/use-hashing'
import { detectDuplicates } from '@/hooks/use-duplicate-detection'
import { scanner } from '@/hooks/use-local-scanner'
import { createFindDuplicates } from '@/lib/find-duplicates'

/** Must be called within a click, because the browser may ask for permission again. */
export const findDuplicates = createFindDuplicates({
  getScan: () => {
    const { progress, files } = scanner.getState()
    return { scanId: progress.scanId, files }
  },
  checkContents,
  getCheck: getContentCheck,
  compare: detectDuplicates,
})
