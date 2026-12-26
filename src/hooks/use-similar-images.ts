import { useMemo, useSyncExternalStore } from 'react'

import { openLocalFile } from '@/adapters/local/open-file'
import { SimilarImageFinder } from '@/core/similarity/similar-image-finder'
import { useDeletedIds } from '@/hooks/use-cleanup'
import { scanner } from '@/hooks/use-local-scanner'
import { withoutDeletedFiles } from '@/lib/similar-list'
import { followOwner, getOwnerId, isSamePerson } from '@/lib/owner'
import { Database, SIMILARITY_DATABASE_NAME } from '@/storage/database'
import { IndexedDbSimilarityStore } from '@/storage/indexed-db-similarity-store'

/** Each worker holds one decoded picture, which can take 256 MB, so there are only a few. */
const MAX_WORKERS = 3

export const finder = new SimilarImageFinder({
  createWorker: () =>
    new Worker(new URL('../workers/image.worker.ts', import.meta.url), { type: 'module' }),
  openFile: openLocalFile,
  store: new IndexedDbSimilarityStore(
    new Database(() => indexedDB, SIMILARITY_DATABASE_NAME, getOwnerId),
  ),
  concurrency: Math.min(MAX_WORKERS, Math.max(1, (navigator.hardwareConcurrency ?? 2) - 1)),
})
followOwner((ownerId, previousId) => {
  // The scanned folder stays open when a guest connects Google Drive, and so do its results.
  if (isSamePerson(ownerId, previousId)) finder.handOver()
  else finder.forget()
  if (ownerId !== null) void finder.load()
})

// A result belongs to one list of files. It must not outlive a new scan or a new check.
let comparedFiles = scanner.getState().files
scanner.subscribe(() => {
  const { files } = scanner.getState()
  if (files === comparedFiles) return
  comparedFiles = files
  finder.clear()
})

/** A part of every scan. Does nothing with files other than pictures. */
export async function findSimilarImages(): Promise<void> {
  const { progress, files } = scanner.getState()
  if (progress.scanId && progress.status !== 'scanning') await finder.find(progress.scanId, files)
}

export function useSimilarImages() {
  const state = useSyncExternalStore(finder.subscribe, finder.getState)
  const deletedIds = useDeletedIds()
  const { result } = state

  return {
    ...state,
    result: useMemo(() => result && withoutDeletedFiles(result, deletedIds), [result, deletedIds]),
    cancel: finder.cancel,
    decide: finder.decide,
    deleteSaved: finder.deleteSaved,
  }
}

export function useIsFindingImages(): boolean {
  return useSyncExternalStore(finder.subscribe, () => finder.getState().status === 'running')
}
