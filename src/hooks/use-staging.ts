import { useMemo, useSyncExternalStore } from 'react'

import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import { StagingManager } from '@/core/staging/staging-manager'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'

export const staging = new StagingManager(new IndexedDbStagingStore())
void staging.load()

export function useStaging() {
  const state = useSyncExternalStore(staging.subscribe, staging.getState)
  const { session } = state
  const totals = useMemo(() => session && calculateStagingTotals(session), [session])
  return { ...state, totals }
}
