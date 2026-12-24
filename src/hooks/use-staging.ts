import { createContext, use, useMemo, useSyncExternalStore } from 'react'

import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import { StagingManager } from '@/core/staging/staging-manager'
import { Database, DRIVE_DATABASE_NAME } from '@/storage/database'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import type { FileSourceKind } from '@/types'

export const database = new Database()
export const staging = new StagingManager(new IndexedDbStagingStore(database))
void staging.load()

/** Plans for Google Drive. The cleanup never reads them, so they cannot lead to a deletion. */
export const driveStaging = new StagingManager(
  new IndexedDbStagingStore(new Database(() => indexedDB, DRIVE_DATABASE_NAME)),
)
void driveStaging.load()

interface StagingContextValue {
  staging: StagingManager
  source: FileSourceKind
}

/** Tells the shared staging components which plans they work on. */
export const StagingContext = createContext<StagingContextValue>({ staging, source: 'local' })

export function useStagingContext(): StagingContextValue {
  return use(StagingContext)
}

export function useStaging(manager: StagingManager = staging) {
  const state = useSyncExternalStore(manager.subscribe, manager.getState)
  const { session } = state
  const totals = useMemo(() => session && calculateStagingTotals(session), [session])
  return { ...state, totals }
}
