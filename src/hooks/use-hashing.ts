import { useSyncExternalStore } from 'react'

import { openLocalFile } from '@/adapters/local/open-file'
import { HashManager } from '@/core/hashing/hash-manager'
import { DEFAULT_CHUNK_SIZE, getDefaultConcurrency } from '@/core/hashing/hash-utils'
import { scanner } from '@/hooks/use-local-scanner'

export const createHashingWorker = () =>
  new Worker(new URL('../workers/hashing.worker.ts', import.meta.url), { type: 'module' })

/** Lives outside React, so hashing keeps running while the user changes pages. */
const hashing = new HashManager({
  createWorker: createHashingWorker,
  openFile: openLocalFile,
  ensureAccess: scanner.ensureAccess,
  onFinish: scanner.recordHashes,
  concurrency: getDefaultConcurrency(navigator.hardwareConcurrency),
  chunkSize: DEFAULT_CHUNK_SIZE,
})

/** Hashes the files of the current scan that have no hashes yet, or all of them again. */
export async function checkContents({ again }: { again: boolean }): Promise<void> {
  const { progress, files } = scanner.getState()
  if (progress.scanId) await hashing.start(progress.scanId, files, { includeHashed: again })
}

export const getContentCheck = () => hashing.getState().progress

export function useHashing() {
  return {
    state: useSyncExternalStore(hashing.subscribe, hashing.getState),
    cancel: hashing.cancel,
  }
}

export function useIsHashing(): boolean {
  return useSyncExternalStore(hashing.subscribe, () => {
    const { status } = hashing.getState().progress
    return status === 'preparing' || status === 'hashing'
  })
}
