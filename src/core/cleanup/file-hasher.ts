import type { FileHasher } from '@/core/cleanup/cleanup-manager'
import type { CreateWorker } from '@/core/hashing/hash-types'
import { HashWorkerClient } from '@/core/hashing/hash-worker-client'

/** Hashes complete files with the existing hashing worker, one at a time. */
export function createFileHasher(createWorker: CreateWorker, chunkSize: number): FileHasher {
  let worker: HashWorkerClient | null = null
  return {
    hash: async (file) => {
      // A crashed worker fails its own file only. The next file gets a new one.
      if (!worker || worker.isClosed) worker = HashWorkerClient.open(createWorker)
      await worker.whenReady().catch(() => {
        throw Object.assign(new Error('The hashing worker did not start'), {
          reason: 'worker-failed',
        })
      })
      return worker.hash(file, chunkSize, () => undefined)
    },
    close: () => worker?.close(),
  }
}
