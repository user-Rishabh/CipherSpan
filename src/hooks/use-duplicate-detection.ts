import { useMemo, useSyncExternalStore } from 'react'

import { DuplicateDetector } from '@/core/deduplication/duplicate-detector'
import { isEligible } from '@/core/deduplication/duplicate-matcher'
import type { DetectionResult } from '@/core/deduplication/duplicate-types'
import { useIsHashing } from '@/hooks/use-hashing'
import { scanner, useScannerState } from '@/hooks/use-local-scanner'
import { staging } from '@/hooks/use-staging'

export const detector = new DuplicateDetector((result) => {
  scanner.recordDuplicates(result.scanId, result.totals)
  void staging.syncDetection(result, scanner.getState().root?.name ?? '')
})

export async function detectDuplicates(): Promise<void> {
  const { progress, files } = scanner.getState()
  if (progress.scanId) await detector.detect(progress.scanId, files)
}

export type DetectionView =
  /** Nothing to compare: no scan, or no file has been hashed. */
  | { status: 'unavailable'; reason: 'no-scan' | 'no-hashes' | 'busy' }
  | { status: 'ready'; eligibleCount: number }
  | { status: 'detecting' }
  | { status: 'failed' }
  | { status: 'completed'; result: DetectionResult }

/** Combines the detector with the current scan, so an outdated result is never shown. */
export function useDuplicateDetection(): { view: DetectionView; detect: () => void } {
  const state = useSyncExternalStore(detector.subscribe, detector.getState)
  const files = useScannerState(({ files }) => files)
  const scanId = useScannerState(({ progress }) => progress.scanId)
  const isScanning = useScannerState(({ progress }) => progress.status === 'scanning')
  const isHashing = useIsHashing()
  const eligibleCount = useMemo(
    () => files.filter((file) => isEligible(file) || file.hashStatus === 'unique-size').length,
    [files],
  )

  function getView(): DetectionView {
    if (isScanning || isHashing) return { status: 'unavailable', reason: 'busy' }
    if (state.status === 'completed' && state.result.source === files) {
      return { status: 'completed', result: state.result }
    }
    if (eligibleCount === 0) {
      return { status: 'unavailable', reason: files.length === 0 ? 'no-scan' : 'no-hashes' }
    }
    if (state.status === 'detecting') return { status: 'detecting' }
    if (state.status === 'failed' && state.scanId === scanId) return { status: 'failed' }
    return { status: 'ready', eligibleCount }
  }

  return { view: getView(), detect: () => void detectDuplicates() }
}
