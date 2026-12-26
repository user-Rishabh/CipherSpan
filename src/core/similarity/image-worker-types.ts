import type {
  ImageComparison,
  ImageFingerprint,
  ImageProblem,
  ImageSketch,
} from '@/core/similarity/image-types'

/** Everything the worker can do, with what goes in and what comes out. */
export interface ImageTasks {
  /** A `Blob` is sent as a reference; its bytes are not copied. */
  read: { input: Blob; output: ReadImage }
  match: { input: readonly ImageFingerprint[]; output: Uint32Array }
  compare: { input: readonly [ImageSketch, ImageSketch]; output: ImageComparison }
}

export interface ReadImage {
  fingerprint: ImageFingerprint
  sketch: ImageSketch
}

export type ImageTask = keyof ImageTasks

export type ImageRequest = {
  [T in ImageTask]: { id: number; task: T; input: ImageTasks[T]['input'] }
}[ImageTask]

export type ImageResponse =
  | { type: 'ready' }
  | { type: 'done'; id: number; output: ImageTasks[ImageTask]['output'] }
  | { type: 'failed'; id: number; problem: ImageProblem }

/** The parts of `Worker` the engine uses, so tests can supply their own. */
export interface ImageWorkerLike {
  onmessage: ((event: MessageEvent<ImageResponse>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
  postMessage: (message: ImageRequest) => void
  terminate: () => void
}

export type CreateImageWorker = () => ImageWorkerLike
