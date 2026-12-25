import { useMemo, useSyncExternalStore } from 'react'

import { isEligible } from '@/core/deduplication/duplicate-matcher'
import { crossMatcher } from '@/hooks/cross-matcher'
import { cleanup } from '@/hooks/use-cleanup'
import { driveCleanup, useTrashedIds } from '@/hooks/use-drive-cleanup'
import { driveScanner } from '@/hooks/use-google-drive'
import { useIsHashing } from '@/hooks/use-hashing'
import { scanner, useScannerState } from '@/hooks/use-local-scanner'

function match(): void {
  const { files: localFiles } = scanner.getState()
  const { files: driveFiles } = driveScanner.getState()
  const { deletedIds } = cleanup.getState()
  const { trashedIds } = driveCleanup.getState()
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
  const trashedIds = useTrashedIds()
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

  /** Copies in the result that a cleanup has moved to the trash since. */
  const trashedCount = useMemo(
    () =>
      state.status === 'completed'
        ? state.result.groups.both
            .flatMap((group) => group.files)
            .filter(({ id }) => trashedIds.has(id)).length
        : 0,
    [state, trashedIds],
  )

  return {
    state,
    match,
    trashedCount,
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
