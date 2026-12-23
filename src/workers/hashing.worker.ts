import { serveHashing, type WorkerScope } from '@/core/hashing/hash-worker-host'

// The project compiles against the DOM library, which types `self` as a window.
void serveHashing(self as unknown as WorkerScope)
