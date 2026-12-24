import { useSyncExternalStore } from 'react'

import { DriveDuplicateDetector } from '@/core/drive/drive-duplicate-detector'
import { driveScanner, getScannedAccount } from '@/hooks/use-google-drive'
import { driveStaging } from '@/hooks/use-staging'

const detector = new DriveDuplicateDetector((result) => {
  void driveStaging.syncDetection(result, getScannedAccount() ?? 'Google Drive')
})

// A result belongs to one list of files. It must not outlive a new scan or a disconnect.
let comparedFiles = driveScanner.getState().files
driveScanner.subscribe(() => {
  const { files } = driveScanner.getState()
  if (files === comparedFiles) return
  comparedFiles = files
  detector.clear()
})

function detect(): void {
  const { progress, files } = driveScanner.getState()
  if (progress.scanId && progress.status !== 'scanning') {
    void detector.detect(progress.scanId, files)
  }
}

export function useDriveDuplicates() {
  const scan = useSyncExternalStore(driveScanner.subscribe, driveScanner.getState)
  return {
    scan,
    detection: useSyncExternalStore(detector.subscribe, detector.getState),
    detect,
  }
}
