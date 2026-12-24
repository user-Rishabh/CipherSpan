import { useMemo, useSyncExternalStore } from 'react'

import { cleanup } from '@/hooks/use-cleanup'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { useScannerState } from '@/hooks/use-local-scanner'
import { driveStaging, useStaging } from '@/hooks/use-staging'
import { getSourceFacts } from '@/lib/overview'
import type { FileNode } from '@/types'

const NO_FILES: readonly FileNode[] = []

/** Everything the overview shows. It only reads what the other pages have produced. */
export function useOverview() {
  const localFiles = useScannerState(({ files }) => files)
  const history = useScannerState((state) => state.history)
  const scanId = useScannerState(({ progress }) => progress.scanId)
  const isScanningLocal = useScannerState(({ progress }) => progress.status === 'scanning')
  const { view } = useDuplicateDetection()
  const { session: localSession, isLoaded: isLocalLoaded } = useStaging()

  const { scan, detection } = useDriveDuplicates()
  const { session: driveSession, isLoaded: isDriveLoaded } = useStaging(driveStaging)

  const { pastReports: localReports, deletedIds } = useSyncExternalStore(
    cleanup.subscribe,
    cleanup.getState,
  )
  const { pastReports: driveReports, trashedIds } = useSyncExternalStore(
    driveCleanup.subscribe,
    driveCleanup.getState,
  )

  const hasLocalScan = !isScanningLocal && history.some(({ id }) => id === scanId)
  const result = view.status === 'completed' ? view.result : null
  const local = useMemo(() => {
    return getSourceFacts({
      kind: 'local',
      files: hasLocalScan ? localFiles : null,
      detection: result && {
        scanId: result.scanId,
        groupCount: result.totals.groupCount,
        redundantBytes: result.totals.recoverableBytes,
      },
      session: localSession,
      removedIds: deletedIds,
    })
  }, [hasLocalScan, localFiles, localSession, result, deletedIds])

  const isScanningDrive = scan.progress.status === 'scanning'
  const hasDriveScan = scan.finishedAt !== null
  const drive = useMemo(() => {
    const result = detection.status === 'completed' ? detection.result : null
    return getSourceFacts({
      kind: 'google-drive',
      files: hasDriveScan ? scan.files : null,
      detection: result && {
        scanId: result.scanId,
        groupCount: result.totals.groupCount,
        redundantBytes: result.totals.redundantBytes,
      },
      session: driveSession,
      removedIds: trashedIds,
    })
  }, [hasDriveScan, scan.files, detection, driveSession, trashedIds])

  return {
    isLoaded: isLocalLoaded && isDriveLoaded,
    sources: [local, drive],
    isScanningLocal,
    isScanningDrive,
    localFiles: hasLocalScan ? localFiles : NO_FILES,
    driveFiles: hasDriveScan ? scan.files : NO_FILES,
    history,
    localReports,
    driveReports,
  }
}

export type Overview = ReturnType<typeof useOverview>
