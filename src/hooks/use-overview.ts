import { useMemo, useSyncExternalStore } from 'react'

import { useCrossMatches } from '@/hooks/use-cross-matches'
import { cleanup } from '@/hooks/use-cleanup'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { useLocalCoverage } from '@/hooks/use-coverage'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { useScannerState } from '@/hooks/use-local-scanner'
import { crossStaging, driveStaging, useStaging } from '@/hooks/use-staging'
import { getNextStep, getPlanProgress } from '@/lib/journey'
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

  const { scan, detection, coverage } = useDriveDuplicates()
  const localCoverage = useLocalCoverage()
  const { session: driveSession, isLoaded: isDriveLoaded } = useStaging(driveStaging)

  const { pastReports: localReports, deletedIds } = useSyncExternalStore(
    cleanup.subscribe,
    cleanup.getState,
  )
  const { pastReports: driveReports, trashedIds } = useSyncExternalStore(
    driveCleanup.subscribe,
    driveCleanup.getState,
  )

  const wasLocalScanStopped = history.some(
    ({ id, status }) => id === scanId && status !== 'completed',
  )
  const hasLocalScan = !isScanningLocal && history.some(({ id }) => id === scanId)
  const result = view.status === 'completed' ? view.result : null
  const local = useMemo(() => {
    return getSourceFacts({
      kind: 'local',
      files: hasLocalScan ? localFiles : null,
      wasStopped: wasLocalScanStopped,
      isIncomplete: localCoverage?.isComplete === false,
      detection: result && {
        scanId: result.scanId,
        groupCount: result.totals.groupCount,
        extraCopies: result.totals.duplicateFiles - result.totals.groupCount,
        redundantBytes: result.totals.recoverableBytes,
      },
      session: localSession,
      removedIds: deletedIds,
    })
  }, [
    hasLocalScan,
    wasLocalScanStopped,
    localFiles,
    localSession,
    localCoverage,
    result,
    deletedIds,
  ])

  const isScanningDrive = scan.progress.status === 'scanning'
  const hasDriveScan = scan.finishedAt !== null
  const drive = useMemo(() => {
    const result = detection.status === 'completed' ? detection.result : null
    return getSourceFacts({
      kind: 'google-drive',
      files: hasDriveScan ? scan.files : null,
      wasStopped: coverage?.isUnfinished,
      isIncomplete: coverage?.isComplete === false,
      detection: result && {
        scanId: result.scanId,
        groupCount: result.totals.groupCount,
        extraCopies: result.totals.redundantCopies,
        redundantBytes: result.totals.redundantBytes,
      },
      session: driveSession,
      removedIds: trashedIds,
    })
  }, [hasDriveScan, scan.files, detection, coverage, driveSession, trashedIds])

  const { session: crossSession, isLoaded: isCrossLoaded } = useStaging(crossStaging)
  const { state: crossState } = useCrossMatches()
  const crossScanId = crossState.status === 'completed' ? crossState.result.scanId : null
  const nextStep = useMemo(() => {
    const cross =
      crossSession && crossSession.scanId === crossScanId
        ? getPlanProgress('cross', crossSession, trashedIds)
        : null
    return getNextStep([local, drive], cross)
  }, [local, drive, crossSession, crossScanId, trashedIds])

  return {
    isLoaded: isLocalLoaded && isDriveLoaded && isCrossLoaded,
    sources: [local, drive],
    nextStep,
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
