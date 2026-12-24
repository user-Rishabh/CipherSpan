import { useMemo, useSyncExternalStore } from 'react'

import { DriveCleanupManager } from '@/core/drive-cleanup/drive-cleanup-manager'
import { buildDriveCleanupPlan } from '@/core/drive-cleanup/drive-cleanup-plan'
import type { DriveCleanupPlan } from '@/core/drive-cleanup/drive-cleanup-types'
import type { DriveDuplicateResult } from '@/core/drive/drive-duplicates'
import { driveDetector, useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { cleanupAuth, driveScanner, driveTrash, getScannedAccount } from '@/hooks/use-google-drive'
import { driveDatabase, driveStaging, useStaging } from '@/hooks/use-staging'
import { IndexedDbDriveCleanupStore } from '@/storage/indexed-db-drive-cleanup-store'
import type { StagingSession } from '@/types'

const LOCK_NAME = 'cipherspan-drive-cleanup'

let cached: {
  session: StagingSession
  result: DriveDuplicateResult
  account: string
  trashedIds: ReadonlySet<string>
  plan: DriveCleanupPlan | null
} | null = null

/** Read before every request, so the plan is rebuilt only when something changed. */
function getPlan(): DriveCleanupPlan | null {
  const { session } = driveStaging.getState()
  const detection = driveDetector.getState()
  const account = getScannedAccount()
  if (!session || account === null || detection.status !== 'completed') return null
  const { result } = detection
  // A saved plan counts only together with a scan of this visit.
  if (result.source !== driveScanner.getState().files) return null

  const { trashedIds } = driveCleanup.getState()
  if (
    cached?.session !== session ||
    cached.result !== result ||
    cached.account !== account ||
    cached.trashedIds !== trashedIds
  ) {
    const plan = buildDriveCleanupPlan(session, result, account, trashedIds)
    cached = { session, result, account, trashedIds, plan }
  }
  return cached.plan
}

function hasCleanupAccess(): boolean {
  const state = cleanupAuth.getState()
  return (
    state.status === 'connected' &&
    state.account !== null &&
    state.account === getScannedAccount() &&
    cleanupAuth.hasValidToken()
  )
}

export const driveCleanup: DriveCleanupManager = new DriveCleanupManager({
  getPlan,
  getAccess: () => (hasCleanupAccess() ? driveTrash : null),
  store: new IndexedDbDriveCleanupStore(driveDatabase),
  // Two tabs could otherwise each remove the copy that the other one keeps.
  runExclusively: async (task) =>
    navigator.locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (!lock) return false
      await task()
      return true
    }),
})
void driveCleanup.load()

// Closing the page would leave the result of the current request unknown.
window.addEventListener('beforeunload', (event) => {
  if (driveCleanup.getState().status === 'running') event.preventDefault()
})

export function useDriveCleanup() {
  const state = useSyncExternalStore(driveCleanup.subscribe, driveCleanup.getState)
  const access = useSyncExternalStore(cleanupAuth.subscribe, cleanupAuth.getState)
  const { session } = useStaging(driveStaging)
  const { detection, scan } = useDriveDuplicates()
  const { trashedIds } = state

  // The inputs decide when the plan has to be read again.
  const plan = useMemo(
    () => (session && detection.status && scan.files && trashedIds ? getPlan() : null),
    [session, detection, scan.files, trashedIds],
  )
  return { state, access, plan, hasStagingPlan: session !== null }
}

export function useIsCleaningDrive(): boolean {
  return useSyncExternalStore(
    driveCleanup.subscribe,
    () => driveCleanup.getState().status === 'running',
  )
}

export function useTrashedIds(): ReadonlySet<string> {
  return useSyncExternalStore(driveCleanup.subscribe, () => driveCleanup.getState().trashedIds)
}
