import { useMemo, useSyncExternalStore } from 'react'

import { openLocalFile } from '@/adapters/local/open-file'
import { isComparablePicture } from '@/core/similarity/image-types'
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

const listPictures = () => scanner.getState().files.filter(isComparablePicture)

// A result belongs to the pictures of one scan. It must not outlive a new scan or a new check of
// them. That other files are read later, for a comparison with Google Drive, doesn't matter.
let compared = { ...scanner.getState(), pictures: listPictures() }
scanner.subscribe(() => {
  const { files, progress } = scanner.getState()
  if (files === compared.files && progress.scanId === compared.progress.scanId) return
  const before = compared
  compared = { ...scanner.getState(), pictures: listPictures() }
  const isSame =
    progress.scanId === before.progress.scanId &&
    compared.pictures.length === before.pictures.length &&
    compared.pictures.every((picture, index) => picture === before.pictures[index])
  if (!isSame) finder.clear()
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
