import { useMemo, useSyncExternalStore } from 'react'

import { DriveDuplicateDetector } from '@/core/drive/drive-duplicate-detector'
import {
  driveScanner,
  getAccountLabel,
  getScannedAccount,
  startDriveScan,
} from '@/hooks/use-google-drive'
import { driveStaging } from '@/hooks/use-staging'
import { getDriveCoverage } from '@/lib/drive-coverage'
import { createScanThenFind } from '@/lib/find-duplicates'

export const driveDetector = new DriveDuplicateDetector((result) => {
  void driveStaging.syncDetection(result, getAccountLabel(getScannedAccount()))
})

// A result belongs to one list of files. It must not outlive a new scan or a disconnect.
let comparedFiles = driveScanner.getState().files
driveScanner.subscribe(() => {
  const { files } = driveScanner.getState()
  if (files === comparedFiles) return
  comparedFiles = files
  driveDetector.clear()
})

async function detect(): Promise<void> {
  const { progress, files } = driveScanner.getState()
  if (progress.scanId && progress.status !== 'scanning') {
    await driveDetector.detect(progress.scanId, files)
  }
}

const scanThenFind = createScanThenFind({
  getProgress: () => driveScanner.getState().progress,
  find: detect,
})

/** Lists the files in Google Drive and finds the duplicates among them. */
export const checkDrive = () => scanThenFind(startDriveScan)

export function useDriveDuplicates() {
  const scan = useSyncExternalStore(driveScanner.subscribe, driveScanner.getState)
  const detection = useSyncExternalStore(driveDetector.subscribe, driveDetector.getState)
  const result = detection.status === 'completed' ? detection.result : null
  const { progress } = scan
  return {
    scan,
    detection,
    /** What the result covers. Null as long as there is none. */
    coverage: useMemo(() => result && getDriveCoverage(result, progress), [result, progress]),
    detect: () => void detect(),
  }
}
