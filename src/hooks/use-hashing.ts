import { useSyncExternalStore } from 'react'

import { openLocalFile } from '@/adapters/local/open-file'
import { HashManager, type HashManagerOptions } from '@/core/hashing/hash-manager'
import { DEFAULT_CHUNK_SIZE, getDefaultConcurrency } from '@/core/hashing/hash-utils'
import { prefilterByHeadTail } from '@/core/hashing/partial-prefilter'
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
  if (!progress.scanId) return
  const needed = files.filter(
    (file) => file.hashStatus !== 'unique-size' && (again || file.hashStatus !== 'hashed'),
  )
  if (needed.length === 0) return

  let toHash = needed
  if (await scanner.ensureAccess()) {
    const result = await prefilterByHeadTail(needed, {
      openFile: openLocalFile,
      otherSizes: getDriveSizes(),
      keepFull: isComparablePicture,
      concurrency: READING_OPTIONS.concurrency,
    })
    if (result.failures.size > 0) {
      scanner.recordHashes(progress.scanId, result.failures)
    }
    if (result.eliminatedIds.size > 0) {
      const stillNeeded = new Set(
        files
          .filter(
            (file) =>
              file.hashStatus !== 'unique-size' &&
              !result.eliminatedIds.has(file.id) &&
              !result.failures.has(file.id),
          )
          .map(({ id }) => id),
      )
      scanner.recordReadingPlan(progress.scanId, stillNeeded)
    }
    toHash = [...result.candidates]
  }

  if (toHash.length > 0) {
    await hashing.start(progress.scanId, toHash, { includeHashed: again })
  }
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
