import { useMemo } from 'react'

import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useScannerState } from '@/hooks/use-local-scanner'
import { listCoverageGaps, type CoverageGap } from '@/lib/coverage-gaps'
import { getLocalCoverage, type LocalCoverage } from '@/lib/local-coverage'

/** What the current scan of a folder covers. Null until a scan has ended. */
export function useLocalCoverage(): LocalCoverage | null {
  const files = useScannerState((state) => state.files)
  const progress = useScannerState((state) => state.progress)
  const history = useScannerState((state) => state.history)
  // Taken from history, because the folder picker of the next scan changes the status.
  const outcome = history.find(({ id }) => id === progress.scanId)?.status
  return useMemo(
    () => (outcome ? getLocalCoverage(files, outcome, progress) : null),
    [files, outcome, progress],
  )
}

/** Everything that the results on this computer and in Google Drive say nothing about. */
export function useCoverageGaps(): readonly CoverageGap[] {
  const local = useLocalCoverage()
  const { coverage: drive } = useDriveDuplicates()
  return useMemo(() => listCoverageGaps(local, drive), [local, drive])
}
