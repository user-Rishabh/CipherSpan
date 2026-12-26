import { classifyFileError } from '@/core/file-errors'
import { compareSketches } from '@/core/similarity/image-compare'
import { createFingerprint, createSketch } from '@/core/similarity/image-fingerprint'
import { findCandidates } from '@/core/similarity/image-matcher'
import { ImageError, type ImageFormat } from '@/core/similarity/image-types'
import type {
  ImageRequest,
  ImageResponse,
  ImageTasks,
  ReadImage,
} from '@/core/similarity/image-worker-types'

export interface DecodedImage {
  format: ImageFormat
  /** In pixels, as shown. */
  width: number
  height: number
  /** The picture scaled to `SAMPLE_SIZE` x `SAMPLE_SIZE`, four bytes for each point. */
  pixels: Uint8ClampedArray
}

/** Rejects with an `ImageError` if the picture can't take part. */
export type DecodeImage = (blob: Blob) => Promise<DecodedImage>

export interface ImageWorkerScope {
  onmessage: ((event: MessageEvent<ImageRequest>) => void) | null
  postMessage: (message: ImageResponse) => void
}

/** Worker side of the protocol. Pictures come from anywhere, so they are only opened here. */
export function serveImages(scope: ImageWorkerScope, decode: DecodeImage): void {
  scope.onmessage = ({ data }) => {
    run(data, decode).then(
      (output) => scope.postMessage({ type: 'done', id: data.id, output }),
      (error: unknown) =>
        scope.postMessage({
          type: 'failed',
          id: data.id,
          problem: error instanceof ImageError ? error.problem : classifyFileError(error),
        }),
    )
  }
  scope.postMessage({ type: 'ready' })
}

async function run(
  request: ImageRequest,
  decode: DecodeImage,
): Promise<ImageTasks[ImageRequest['task']]['output']> {
  switch (request.task) {
    case 'read':
      return read(request.input, decode)
    case 'match':
      return findCandidates(request.input)
    case 'compare':
      return compareSketches(...request.input)
  }
}

async function read(blob: Blob, decode: DecodeImage): Promise<ReadImage> {
  const { pixels, ...details } = await decode(blob)
  return {
    fingerprint: createFingerprint(pixels, details),
    sketch: { rgb: createSketch(pixels), aspect: details.width / details.height },
  }
}
