import type { CreateWorker, HashRequest, HashResponse, WorkerLike } from '@/core/hashing/hash-types'
import { createHashers } from '@/core/hashing/hash-utils'
import { serveHashing, type WorkerScope } from '@/core/hashing/hash-worker-host'

export interface FakeWorker extends WorkerLike {
  terminated: boolean
  requests: HashRequest[]
  /** Raises the event a browser fires when a worker script throws or fails to load. */
  crash: () => void
  /** Delivers a message as if the worker had sent it. */
  emit: (message: HashResponse) => void
}

function createShell(): FakeWorker {
  const worker: FakeWorker = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminated: false,
    requests: [],
    postMessage: (message) => {
      worker.requests.push(message)
    },
    terminate: () => {
      worker.terminated = true
    },
    crash: () => worker.onerror?.({} as ErrorEvent),
    emit: (data) => {
      if (!worker.terminated) worker.onmessage?.({ data } as MessageEvent)
    },
  }
  return worker
}

/** Runs the real worker code on this thread, with messages delivered asynchronously. */
export function createHashingWorker(): FakeWorker {
  const worker = createShell()
  const scope: WorkerScope = {
    onmessage: null,
    postMessage: (message) => setImmediate(() => worker.emit(message)),
  }
  worker.postMessage = (message) => {
    worker.requests.push(message)
    setImmediate(() => {
      if (!worker.terminated) scope.onmessage?.({ data: message } as MessageEvent<HashRequest>)
    })
  }
  void serveHashing(scope, createHashers)
  return worker
}

/** Reports ready, then stays silent so the test can decide what happens. */
export function createSilentWorker(): FakeWorker {
  const worker = createShell()
  queueMicrotask(() => worker.emit({ type: 'ready' }))
  return worker
}

/** Fails while loading. */
export function createBrokenWorker(): FakeWorker {
  const worker = createShell()
  queueMicrotask(() => worker.crash())
  return worker
}

/** Keeps every worker that was created, for later inspection. */
export function trackWorkers(create: (index: number) => FakeWorker): {
  workers: FakeWorker[]
  createWorker: CreateWorker
} {
  const workers: FakeWorker[] = []
  return {
    workers,
    createWorker: () => {
      const worker = create(workers.length)
      workers.push(worker)
      return worker
    },
  }
}
