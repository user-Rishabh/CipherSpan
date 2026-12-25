import { useMemo, useSyncExternalStore } from 'react'

import { CleanupManager } from '@/core/cleanup/cleanup-manager'
import { buildCleanupPlan } from '@/core/cleanup/cleanup-plan'
import type { CleanupPlan } from '@/core/cleanup/cleanup-types'
import { createFileHasher } from '@/core/cleanup/file-hasher'
import { DEFAULT_CHUNK_SIZE } from '@/core/hashing/hash-utils'
import { detector, useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { createHashingWorker } from '@/hooks/use-hashing'
import { scanner, useScannerState } from '@/hooks/use-local-scanner'
import { database, staging, useStaging } from '@/hooks/use-staging'
import { blockOwnerChangeWhile, followOwner, getOwnerId } from '@/lib/owner'
import { IndexedDbCleanupStore } from '@/storage/indexed-db-cleanup-store'
import type { FileNode, StagingSession } from '@/types'

let cached: {
  session: StagingSession
  files: readonly FileNode[]
  deletedIds: ReadonlySet<string>
  plan: CleanupPlan
} | null = null

/** Read before every deletion, so the plan is rebuilt only when something changed. */
function getPlan(): CleanupPlan | null {
  const { session } = staging.getState()
  const { files, progress } = scanner.getState()
  const detection = detector.getState()
  const isCurrent =
    session !== null &&
    session.scanId === progress.scanId &&
    detection.status === 'completed' &&
    detection.result.source === files
  if (!isCurrent) return null

  const { deletedIds } = cleanup.getState()
  if (cached?.session !== session || cached.files !== files || cached.deletedIds !== deletedIds) {
    cached = { session, files, deletedIds, plan: buildCleanupPlan(session, files, deletedIds) }
  }
  return cached.plan
}

export const cleanup: CleanupManager = new CleanupManager({
  getOwnerId,
  getPlan,
  getAccess: scanner.getCleanupAccess,
  createHasher: () => createFileHasher(createHashingWorker, DEFAULT_CHUNK_SIZE),
  store: new IndexedDbCleanupStore(database),
})
followOwner((ownerId) => {
  cleanup.forget()
  if (ownerId !== null) void cleanup.load()
})
blockOwnerChangeWhile(() => cleanup.getState().status === 'running')

// Closing the page would leave the current file in an unknown state.
window.addEventListener('beforeunload', (event) => {
  if (cleanup.getState().status === 'running') event.preventDefault()
})

export function useCleanup() {
  const state = useSyncExternalStore(cleanup.subscribe, cleanup.getState)
  const { session } = useStaging()
  const files = useScannerState((scan) => scan.files)
  const { view } = useDuplicateDetection()
  const { deletedIds } = state

  // The inputs decide when the plan has to be read again.
  const plan = useMemo(
    () => (session && files && view.status && deletedIds ? getPlan() : null),
    [session, files, view.status, deletedIds],
  )
  return { state, plan, hasStagingPlan: session !== null }
}

export function useIsCleaning(): boolean {
  return useSyncExternalStore(cleanup.subscribe, () => cleanup.getState().status === 'running')
}

/** How many files of a plan have been deleted by a recorded cleanup. */
export function useDeletedCount(session: StagingSession): number {
  const { deletedIds } = useSyncExternalStore(cleanup.subscribe, cleanup.getState)
  return useMemo(
    () =>
      session.groups.flatMap(({ files }) => files).filter(({ id }) => deletedIds.has(id)).length,
    [session, deletedIds],
  )
}
