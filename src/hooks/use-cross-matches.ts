import { useMemo, useSyncExternalStore } from 'react'

import { isEligible } from '@/core/deduplication/duplicate-matcher'
import { crossMatcher } from '@/hooks/cross-matcher'
import { compareWithDrive, useDeferredReading } from '@/hooks/compare-with-drive'
import { useIsCleaning } from '@/hooks/use-cleanup'
import { useIsCleaningDrive, useTrashedIds } from '@/hooks/use-drive-cleanup'
import { driveScanner } from '@/hooks/use-google-drive'
import { useIsHashing } from '@/hooks/use-hashing'
import { useScannerState } from '@/hooks/use-local-scanner'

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
  const reading = useDeferredReading()
  const isCleaningLocal = useIsCleaning()
  const isCleaningDrive = useIsCleaningDrive()
  /** Read, or known to need no reading for the folder itself. */
  const readyCount = useMemo(
    () => files.filter((file) => isEligible(file) || file.hashStatus === 'unique-size').length,
    [files],
  )
  /** Without a size, nothing can be ruled out and nothing can be compared. */
  const unknownDriveFiles = useMemo(
    () =>
      drive.files.filter(
        ({ origin, sizeBytes }) =>
          origin.kind === 'google-drive' && origin.support === 'no-checksum' && sizeBytes === null,
      ).length,
    [drive.files],
  )

  function getLocalStatus(): SideStatus {
    if (progress.status === 'scanning' || isHashing) return 'busy'
    if (files.length === 0) return 'missing'
    return readyCount === 0 ? 'needs-hashes' : 'ready'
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
    match: () => void compareWithDrive(),
    reading,
    unknownDriveFiles,
    /** Files are being removed, so nothing may change the lists now. */
    isLocked: isCleaningLocal || isCleaningDrive,
    trashedCount,
    rootName,
    local: {
      status: getLocalStatus(),
      fileCount: files.length,
      readyCount,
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
