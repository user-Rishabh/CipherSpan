import { useSyncExternalStore } from 'react'

import { HashManager } from '@/core/hashing/hash-manager'
import { listDeferredFiles } from '@/core/hashing/reading-plan'
import { crossMatcher } from '@/hooks/cross-matcher'
import { getDriveSizes } from '@/hooks/drive-sizes'
import { cleanup } from '@/hooks/use-cleanup'
import { detectDuplicates, detector } from '@/hooks/use-duplicate-detection'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { driveScanner } from '@/hooks/use-google-drive'
import { hashing, READING_OPTIONS } from '@/hooks/use-hashing'
import { scanner } from '@/hooks/use-local-scanner'

const isCleaning = () =>
  cleanup.getState().status === 'running' || driveCleanup.getState().status === 'running'

/** Has its own progress, so that the page of the folder keeps showing the check of the folder. */
export const deferredReading = new HashManager({
  ...READING_OPTIONS,
  onFinish: (scanId, outcomes) => {
    // A running cleanup relies on the list of files that it was approved for.
    if (!isCleaning()) scanner.recordHashes(scanId, outcomes)
  },
})

/** The list changes when files are added to it, so the exact result is worked out again from it. */
async function refreshExactResult(before: readonly unknown[]): Promise<void> {
  const state = detector.getState()
  if (scanner.getState().files === before) return
  if (state.status === 'completed' && state.result.source === before) await detectDuplicates()
}

/**
 * Compares this computer with Google Drive. Files that were left out because no other file in the
 * folder has their size are read first, if a file in Google Drive has it. Best called within a
 * click, because the browser may have to ask for permission again.
 */
export async function compareWithDrive(): Promise<void> {
  const scanId = scanner.getState().progress.scanId
  const driveScanId = driveScanner.getState().progress.scanId
  const { status } = deferredReading.getState().progress
  if (!scanId || !driveScanId || isCleaning() || status === 'preparing' || status === 'hashing') {
    return
  }
  const { files } = scanner.getState()
  await deferredReading.start(scanId, listDeferredFiles(files, getDriveSizes()))
  if (scanner.getState().progress.scanId !== scanId || isCleaning()) return
  await refreshExactResult(files)

  // Files that could not be read, or were stopped, are listed as not confirmed.
  if (driveScanner.getState().progress.scanId !== driveScanId) return
  const { deletedIds } = cleanup.getState()
  const { trashedIds } = driveCleanup.getState()
  await crossMatcher.match({
    localScanId: scanId,
    // Files that a cleanup has removed since the scan are not copies any more.
    localFiles: scanner.getState().files.filter(({ id }) => !deletedIds.has(id)),
    driveScanId,
    driveFiles: driveScanner.getState().files.filter(({ id }) => !trashedIds.has(id)),
  })
}

/** Nothing else may read the folder at the same time, or change what is compared. */
const startedFor = { local: null as string | null, drive: null as string | null }
function stopIfOutdated(): void {
  const { status } = deferredReading.getState().progress
  const local = scanner.getState().progress.scanId
  const drive = driveScanner.getState().progress.scanId
  const isSame = local === startedFor.local && drive === startedFor.drive
  Object.assign(startedFor, { local, drive })
  if (status !== 'preparing' && status !== 'hashing') return
  const reading = hashing.getState().progress.status
  if (!isSame || isCleaning() || reading === 'preparing' || reading === 'hashing') {
    deferredReading.cancel()
  }
}
for (const { subscribe } of [scanner, driveScanner, cleanup, driveCleanup, hashing]) {
  subscribe(stopIfOutdated)
}

export function useDeferredReading() {
  return {
    ...useSyncExternalStore(deferredReading.subscribe, deferredReading.getState),
    cancel: deferredReading.cancel,
  }
}
