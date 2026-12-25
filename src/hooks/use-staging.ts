import { createContext, use, useMemo, useSyncExternalStore } from 'react'

import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import { findStagingConflicts, type OtherPlans } from '@/core/staging/staging-conflicts'
import { StagingManager } from '@/core/staging/staging-manager'
import type { PlanSource } from '@/core/staging/staging-types'
import { followOwner, getOwnerId } from '@/lib/owner'
import {
  CROSS_DATABASE_NAME,
  Database,
  DATABASE_NAME,
  DRIVE_DATABASE_NAME,
} from '@/storage/database'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import type { StagingDecision, StagingGroup } from '@/types'

export const database = new Database(() => indexedDB, DATABASE_NAME, getOwnerId)
export const driveDatabase = new Database(() => indexedDB, DRIVE_DATABASE_NAME, getOwnerId)

/** All plans, except the ones of the given source. */
export function listOtherPlans(own: PlanSource): readonly OtherPlans[] {
  return PLAN_SOURCES.filter((source) => source !== own).map((source) => ({
    source,
    ...managers[source].getState(),
  }))
}

function createManager(source: PlanSource, plans: Database): StagingManager {
  return new StagingManager(new IndexedDbStagingStore(plans), () => listOtherPlans(source))
}

export const staging = createManager('local', database)

/** Plans for Google Drive. The cleanup of local files never reads them. */
export const driveStaging = createManager('google-drive', driveDatabase)

/** Plans for files that are on both sides. No cleanup reads them. */
export const crossStaging = createManager(
  'cross',
  new Database(() => indexedDB, CROSS_DATABASE_NAME, getOwnerId),
)

const managers: Record<PlanSource, StagingManager> = {
  local: staging,
  'google-drive': driveStaging,
  cross: crossStaging,
}
const PLAN_SOURCES = Object.keys(managers) as PlanSource[]
followOwner((ownerId) => {
  for (const manager of Object.values(managers)) manager.forget()
  if (ownerId === null) return
  for (const manager of Object.values(managers)) void manager.load()
})

interface StagingContextValue {
  staging: StagingManager
  source: PlanSource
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

/** Finds files that another plan has staged already. Up to date with all plans. */
export function useStagingConflicts() {
  const { source } = useStagingContext()
  // Any change to one of the plans can create or settle a conflict.
  const local = useSyncExternalStore(staging.subscribe, staging.getState)
  const drive = useSyncExternalStore(driveStaging.subscribe, driveStaging.getState)
  const cross = useSyncExternalStore(crossStaging.subscribe, crossStaging.getState)
  return useMemo(() => {
    const plans: readonly OtherPlans[] = [
      { source: 'local', ...local },
      { source: 'google-drive', ...drive },
      { source: 'cross', ...cross },
    ]
    const others = plans.filter((plan) => plan.source !== source)
    return (group: StagingGroup, decision: StagingDecision | undefined) =>
      findStagingConflicts(group, decision, others)
  }, [source, local, drive, cross])
}
