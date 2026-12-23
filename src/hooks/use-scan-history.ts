import type { LoadState, ScanSummary } from '@/types'

const EMPTY_HISTORY: LoadState<readonly ScanSummary[]> = { status: 'ready', data: [] }

/** Finished scans, newest first. Always empty until scan storage exists. */
export function useScanHistory(): LoadState<readonly ScanSummary[]> {
  return EMPTY_HISTORY
}
