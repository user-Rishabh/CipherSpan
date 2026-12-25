import { useSyncExternalStore } from 'react'

import { createFileHasher } from '@/core/cleanup/file-hasher'
import { DriveCleanupManager } from '@/core/drive-cleanup/drive-cleanup-manager'
import {
  buildDriveCleanupPlan,
  mergeDriveCleanupPlans,
  type ConfirmedGroups,
  type PlanSection,
} from '@/core/drive-cleanup/drive-cleanup-plan'
import type { DriveCleanupPlan } from '@/core/drive-cleanup/drive-cleanup-types'
import { createLocalMasterVerifier } from '@/core/drive-cleanup/local-master-verifier'
import { DEFAULT_CHUNK_SIZE } from '@/core/hashing/hash-utils'
import { crossMatcher, getConfirmedCrossGroups } from '@/hooks/cross-matcher'
import { driveDetector } from '@/hooks/use-drive-duplicates'
import {
  cleanupAuth,
  driveScanner,
  driveTrash,
  getAccountLabel,
  getScannedAccount,
} from '@/hooks/use-google-drive'
import { createHashingWorker } from '@/hooks/use-hashing'
import { scanner, useScannerState } from '@/hooks/use-local-scanner'
import {
  crossStaging,
  driveDatabase,
  driveStaging,
  listOtherPlans,
  staging,
  useStaging,
} from '@/hooks/use-staging'
import { blockOwnerChangeWhile, followOwner, getOwnerId } from '@/lib/owner'
import { IndexedDbDriveCleanupStore } from '@/storage/indexed-db-drive-cleanup-store'
import type { StagingSession } from '@/types'

const LOCK_NAME = 'cipherspan-drive-cleanup'

let cached: { inputs: readonly unknown[]; plan: DriveCleanupPlan | null } | null = null

/** Read before every request, so the plan is rebuilt only when something changed. */
function getPlan(): DriveCleanupPlan | null {
  const account = getScannedAccount()
  const { files, progress } = driveScanner.getState()
  const { scanId } = progress
  // The plans that are open belong to the owner, and so must the files.
  if (account === null || !scanId || getOwnerId() !== `google:${account.id}`) return null

  // A saved plan counts only together with a comparison of this visit.
  const detection = driveDetector.getState()
  const driveResult =
    detection.status === 'completed' && detection.result.source === files ? detection.result : null
  const cross = getConfirmedCrossGroups()
  const plans = [staging, driveStaging, crossStaging].map((manager) => manager.getState())
  // Conflicts between the plans can only be ruled out once all have been read.
  if (plans.some(({ isLoaded }) => !isLoaded)) return null

  const { trashedIds } = driveCleanup.getState()
  const inputs = [account.id, scanId, driveResult, cross?.result, trashedIds, ...plans]
  if (cached && inputs.every((value, index) => value === cached?.inputs[index])) return cached.plan

  const build = (
    source: PlanSection['source'],
    session: StagingSession | null,
    confirmed: ConfirmedGroups | null | undefined,
  ) =>
    session && confirmed
      ? buildDriveCleanupPlan(
          { source, session, confirmed, otherPlans: listOtherPlans(source) },
          scanId,
          getAccountLabel(account),
          trashedIds,
        )
      : null
  const plan = mergeDriveCleanupPlans([
    build('google-drive', driveStaging.getState().session, driveResult),
    build('cross', crossStaging.getState().session, cross?.confirmed),
  ])
  cached = { inputs, plan }
  return plan
}

function hasCleanupAccess(): boolean {
  const state = cleanupAuth.getState()
  return (
    state.status === 'connected' &&
    state.accountId === getScannedAccount()?.id &&
    cleanupAuth.hasValidToken()
  )
}

export const driveCleanup: DriveCleanupManager = new DriveCleanupManager({
  getOwnerId,
  getPlan,
  getAccess: () => (hasCleanupAccess() ? driveTrash : null),
  createLocalVerifier: () =>
    createLocalMasterVerifier(scanner.getCleanupAccess(), () =>
      createFileHasher(createHashingWorker, DEFAULT_CHUNK_SIZE),
    ),
  store: new IndexedDbDriveCleanupStore(driveDatabase),
  // Two tabs could otherwise each remove the copy that the other one keeps.
  runExclusively: async (task) =>
    navigator.locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (!lock) return false
      await task()
      return true
    }),
})
followOwner((ownerId) => {
  driveCleanup.forget()
  if (ownerId !== null) void driveCleanup.load()
})
blockOwnerChangeWhile(() => driveCleanup.getState().status === 'running')

// Closing the page would leave the result of the current request unknown.
window.addEventListener('beforeunload', (event) => {
  if (driveCleanup.getState().status === 'running') event.preventDefault()
})

/** Calls back whenever something changes that the plan is made from. */
function subscribeToPlan(onChange: () => void): () => void {
  const stops = [
    staging,
    driveStaging,
    crossStaging,
    driveScanner,
    driveDetector,
    crossMatcher,
    driveCleanup,
  ].map(({ subscribe }) => subscribe(onChange))
  return () => stops.forEach((stop) => stop())
}

export function useDriveCleanup() {
  const { session: driveSession } = useStaging(driveStaging)
  const { session: crossSession } = useStaging(crossStaging)
  return {
    state: useSyncExternalStore(driveCleanup.subscribe, driveCleanup.getState),
    access: useSyncExternalStore(cleanupAuth.subscribe, cleanupAuth.getState),
    plan: useSyncExternalStore(subscribeToPlan, getPlan),
    hasStagingPlan: driveSession !== null || crossSession !== null,
    /** Name of the scanned folder, which holds the copies to keep on this computer. */
    rootName: useScannerState(({ root }) => root?.name ?? ''),
  }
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
