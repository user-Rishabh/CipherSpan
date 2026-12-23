import { useMemo } from 'react'

import { useScannerState } from '@/hooks/use-local-scanner'
import type { LoadState, ScanSummary } from '@/types'

/** Scans finished since the page was opened, newest first. Not saved between visits yet. */
export function useScanHistory(): LoadState<readonly ScanSummary[]> {
  const history = useScannerState((state) => state.history)
  return useMemo(() => ({ status: 'ready', data: history }), [history])
}
