import { SAMPLE_SIZE } from '@/core/similarity/image-fingerprint'
import { MAX_HEADER_BYTES, readImageHeader } from '@/core/similarity/image-header'
import { ImageError } from '@/core/similarity/image-types'
import type { DecodedImage } from '@/core/similarity/image-worker-host'

export const MAX_IMAGE_BYTES = 100 * 1024 * 1024
/** A decoded picture takes four bytes for each pixel, so this is up to 256 MB in one worker. */
export const MAX_IMAGE_PIXELS = 64_000_000

/** Opens a picture with the browser's own decoder. Runs only inside a worker. */
export async function decodeImage(blob: Blob): Promise<DecodedImage> {
  if (blob.size > MAX_IMAGE_BYTES) throw new ImageError('too-large')
  const header = readImageHeader(
    new Uint8Array(await blob.slice(0, MAX_HEADER_BYTES).arrayBuffer()),
  )
  if (!header) throw new ImageError('damaged')
  if (header.isAnimated) throw new ImageError('animated')
  if (header.width * header.height > MAX_IMAGE_PIXELS) throw new ImageError('too-large')

  // The type comes from the contents, not from the name, which can be wrong.
  const typed = blob.slice(0, blob.size, `image/${header.format}`)
  const bitmap = await createImageBitmap(typed, { imageOrientation: 'from-image' }).catch(
    (error: unknown) => {
      throw new ImageError('damaged', { cause: error })
    },
  )
  try {
    const canvas = new OffscreenCanvas(SAMPLE_SIZE, SAMPLE_SIZE)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new ImageError('failed')
    // Transparent places would otherwise count as black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
    return {
      format: header.format,
      width: bitmap.width,
      height: bitmap.height,
      pixels: context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data,
    }
  } finally {
    bitmap.close()
  }
}
