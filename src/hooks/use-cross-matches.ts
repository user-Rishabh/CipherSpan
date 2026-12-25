import { useMemo, useSyncExternalStore } from 'react'

import { CrossMatchManager } from '@/core/cross-environment/cross-match-manager'
import { isEligible } from '@/core/deduplication/duplicate-matcher'
import { cleanup } from '@/hooks/use-cleanup'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { driveScanner } from '@/hooks/use-google-drive'
import { useIsHashing } from '@/hooks/use-hashing'
import { scanner, useScannerState } from '@/hooks/use-local-scanner'
import { crossStaging } from '@/hooks/use-staging'

export const crossMatcher = new CrossMatchManager((result) => {
  void crossStaging.syncDetection(
    { scanId: result.scanId, groups: result.groups.both },
    scanner.getState().root?.name ?? '',
  )
})

/** Everything a result depends on. */
const readInputs = () =>
  [
    scanner.getState().files,
    driveScanner.getState().files,
    cleanup.getState().deletedIds,
    driveCleanup.getState().trashedIds,
  ] as const

// A result describes exactly these lists. It must not outlive a scan, new hashes or a cleanup.
let compared = readInputs()
function clearIfOutdated(): void {
  const next = readInputs()
  if (next.every((value, index) => value === compared[index])) return
  compared = next
  crossMatcher.clear()
}
for (const { subscribe } of [scanner, driveScanner, cleanup, driveCleanup]) {
  subscribe(clearIfOutdated)
}

function match(): void {
  const [localFiles, driveFiles, deletedIds, trashedIds] = readInputs()
  const localScanId = scanner.getState().progress.scanId
  const driveScanId = driveScanner.getState().progress.scanId
  if (!localScanId || !driveScanId) return
  void crossMatcher.match({
    localScanId,
    // Files that a cleanup has removed since the scan are not copies any more.
    localFiles: localFiles.filter(({ id }) => !deletedIds.has(id)),
    driveScanId,
    driveFiles: driveFiles.filter(({ id }) => !trashedIds.has(id)),
  })
}

export type SideStatus = 'missing' | 'busy' | 'needs-hashes' | 'ready'

export function useCrossMatches() {
  const state = useSyncExternalStore(crossMatcher.subscribe, crossMatcher.getState)
  const files = useScannerState((scan) => scan.files)
  const progress = useScannerState((scan) => scan.progress)
  const rootName = useScannerState(({ root }) => root?.name ?? '')
  const localFailure = useScannerState(({ failureMessage }) => failureMessage)
  const isHashing = useIsHashing()
  const drive = useSyncExternalStore(driveScanner.subscribe, driveScanner.getState)
  const hashedCount = useMemo(() => files.filter(isEligible).length, [files])

  function getLocalStatus(): SideStatus {
    if (progress.status === 'scanning' || isHashing) return 'busy'
    if (files.length === 0) return 'missing'
    return hashedCount === 0 ? 'needs-hashes' : 'ready'
  }

  function getDriveStatus(): SideStatus {
    if (drive.progress.status === 'scanning') return 'busy'
    return drive.files.length === 0 ? 'missing' : 'ready'
  }

  return {
    state,
    match,
    rootName,
    local: {
      status: getLocalStatus(),
      fileCount: files.length,
      hashedCount,
      failure: localFailure,
      /** Whether files may be missing from the list. */
      isPartial: progress.status !== 'completed' || progress.errorCount > 0,
    },
    drive: {
      status: getDriveStatus(),
      fileCount: drive.files.length,
      failure: drive.failure,
      isPartial: drive.progress.status !== 'completed' || drive.progress.unreadableEntries > 0,
    },
  }
}

export type CrossMatches = ReturnType<typeof useCrossMatches>
