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

function startHashing(includeHashed: boolean): void {
  const { progress, files } = scanner.getState()
  if (progress.scanId) void hashing.start(progress.scanId, files, { includeHashed })
}

const actions = {
  /** Hashes every file of the current scan that has no hashes yet. */
  hashRemaining: () => startHashing(false),
  /** Discards existing hashes and reads every file again. */
  hashAllAgain: () => startHashing(true),
  cancel: hashing.cancel,
}

export function useHashing() {
  return { state: useSyncExternalStore(hashing.subscribe, hashing.getState), ...actions }
}

export function useIsHashing(): boolean {
  return useSyncExternalStore(hashing.subscribe, () => {
    const { status } = hashing.getState().progress
    return status === 'preparing' || status === 'hashing'
  })
}
