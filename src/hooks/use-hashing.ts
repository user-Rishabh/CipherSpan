import { useSyncExternalStore } from 'react'

import { openLocalFile } from '@/adapters/local/open-file'
import { HashManager, type HashManagerOptions } from '@/core/hashing/hash-manager'
import { DEFAULT_CHUNK_SIZE, getDefaultConcurrency } from '@/core/hashing/hash-utils'
import { selectFilesToRead } from '@/core/hashing/reading-plan'
import { isComparablePicture } from '@/core/similarity/image-types'
import { getDriveSizes } from '@/hooks/drive-sizes'
import { scanner } from '@/hooks/use-local-scanner'

export const createHashingWorker = () =>
  new Worker(new URL('../workers/hashing.worker.ts', import.meta.url), { type: 'module' })

export const READING_OPTIONS: Omit<HashManagerOptions, 'onFinish'> = {
  createWorker: createHashingWorker,
  openFile: openLocalFile,
  ensureAccess: scanner.ensureAccess,
  concurrency: getDefaultConcurrency(navigator.hardwareConcurrency),
  chunkSize: DEFAULT_CHUNK_SIZE,
}

/** Lives outside React, so hashing keeps running while the user changes pages. */
export const hashing = new HashManager({ ...READING_OPTIONS, onFinish: scanner.recordHashes })

/**
 * Works out which files can have a copy at all. If Google Drive has been scanned already, its
 * sizes count too. Otherwise `compareWithDrive` reads what is missing later.
 */
export function planReading(): void {
  const { progress, files } = scanner.getState()
  if (!progress.scanId) return
  const needs = { otherSizes: getDriveSizes(), isNeededAnyway: isComparablePicture }
  scanner.recordReadingPlan(progress.scanId, selectFilesToRead(files, needs))
}

/** Hashes the files that need it and have no hashes yet, or all of those again. */
export async function checkContents({ again }: { again: boolean }): Promise<void> {
  const { progress, files } = scanner.getState()
  const needed = files.filter(({ hashStatus }) => hashStatus !== 'unique-size')
  if (progress.scanId) await hashing.start(progress.scanId, needed, { includeHashed: again })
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
