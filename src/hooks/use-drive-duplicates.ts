import { useSyncExternalStore } from 'react'

import { DriveDuplicateDetector } from '@/core/drive/drive-duplicate-detector'
import {
  driveScanner,
  getAccountLabel,
  getScannedAccount,
  startDriveScan,
} from '@/hooks/use-google-drive'
import { driveStaging } from '@/hooks/use-staging'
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
  return {
    scan,
    detection: useSyncExternalStore(driveDetector.subscribe, driveDetector.getState),
    detect: () => void detect(),
  }
}
