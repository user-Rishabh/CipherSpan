import { classifyFileError } from '@/core/file-errors'
import type { HashRequest, HashResponse } from '@/core/hashing/hash-types'
import { createHashers, hashBlob, type Hashers } from '@/core/hashing/hash-utils'

export const HEARTBEAT_INTERVAL_MS = 2_000
const PROGRESS_INTERVAL_MS = 100

export interface WorkerScope {
  onmessage: ((event: MessageEvent<HashRequest>) => void) | null
  postMessage: (message: HashResponse) => void
}

/** Worker side of the protocol. Handles one job at a time. */
export async function serveHashing(
  scope: WorkerScope,
  loadHashers: () => Promise<Hashers> = createHashers,
): Promise<void> {
  let hashers: Hashers
  try {
    hashers = await loadHashers()
  } catch (error) {
    scope.postMessage({ type: 'init-failed', message: String(error) })
    return
  }

  scope.onmessage = ({ data }) => {
    void runJob(scope, hashers, data)
  }
  scope.postMessage({ type: 'ready' })
}

async function runJob(
  scope: WorkerScope,
  hashers: Hashers,
  { jobId, blob, chunkSize }: HashRequest,
): Promise<void> {
  const heartbeat = setInterval(
    () => scope.postMessage({ type: 'heartbeat' }),
    HEARTBEAT_INTERVAL_MS,
  )
  let lastReport = performance.now()

  try {
    const hashes = await hashBlob(blob, hashers, chunkSize, (bytesProcessed) => {
      const now = performance.now()
      if (now - lastReport < PROGRESS_INTERVAL_MS) return
      lastReport = now
      scope.postMessage({ type: 'progress', jobId, bytesProcessed })
    })
    scope.postMessage({ type: 'done', jobId, hashes, bytesProcessed: blob.size })
  } catch (error) {
    // Failed reads raise a DOMException; anything else comes from the hash library.
    const reason = error instanceof DOMException ? classifyFileError(error) : 'hash-error'
    scope.postMessage({ type: 'failed', jobId, reason })
  } finally {
    clearInterval(heartbeat)
  }
}
