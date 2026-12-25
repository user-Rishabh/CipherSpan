import { useSyncExternalStore } from 'react'

import { DriveDuplicateDetector } from '@/core/drive/drive-duplicate-detector'
import { driveScanner, getAccountLabel, getScannedAccount } from '@/hooks/use-google-drive'
import { driveStaging } from '@/hooks/use-staging'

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

function detect(): void {
  const { progress, files } = driveScanner.getState()
  if (progress.scanId && progress.status !== 'scanning') {
    void driveDetector.detect(progress.scanId, files)
  }
}

export function useDriveDuplicates() {
  const scan = useSyncExternalStore(driveScanner.subscribe, driveScanner.getState)
  return {
    scan,
    detection: useSyncExternalStore(driveDetector.subscribe, driveDetector.getState),
    detect,
  }
}
