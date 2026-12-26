import {
  FINGERPRINT_VERSION,
  type ImageFingerprint,
  type ImageFormat,
} from '@/core/similarity/image-types'

/** Pictures are scaled to a square of this size first, so that all are treated alike. */
export const SAMPLE_SIZE = 192
/** Divides the sample evenly, like every other size used here. */
export const SKETCH_SIZE = 96

const HASH_INPUT = 32
const HASH_SIDE = 8

/** Averages blocks of pixels. `pixels` holds four bytes for each point of the sample. */
function shrink(pixels: Uint8ClampedArray, columns: number, rows: number): Float64Array {
  const sums = new Float64Array(columns * rows)
  const counts = new Float64Array(columns * rows)
  for (let y = 0; y < SAMPLE_SIZE; y += 1) {
    const row = Math.floor((y * rows) / SAMPLE_SIZE)
    for (let x = 0; x < SAMPLE_SIZE; x += 1) {
      const cell = row * columns + Math.floor((x * columns) / SAMPLE_SIZE)
      const at = (y * SAMPLE_SIZE + x) * 4
      const brightness =
        0.299 * (pixels[at] as number) +
        0.587 * (pixels[at + 1] as number) +
        0.114 * (pixels[at + 2] as number)
      sums[cell] = (sums[cell] as number) + brightness
      counts[cell] = (counts[cell] as number) + 1
    }
  }
  return sums.map((sum, cell) => sum / (counts[cell] as number))
}

const COSINES = Float64Array.from({ length: HASH_INPUT * HASH_INPUT }, (_, index) => {
  const frequency = Math.floor(index / HASH_INPUT)
  const position = index % HASH_INPUT
  return Math.cos((Math.PI * (2 * position + 1) * frequency) / (2 * HASH_INPUT))
})

/**
 * pHash: keeps whether each of the slowest waves of the picture is stronger than the typical
 * one. Size, compression and brightness hardly change that.
 */
function getPerceptualHash(pixels: Uint8ClampedArray): string {
  const grey = shrink(pixels, HASH_INPUT, HASH_INPUT)
  const waves: number[] = []
  for (let v = 0; v < HASH_SIDE; v += 1) {
    for (let u = 0; u < HASH_SIDE; u += 1) {
      let sum = 0
      for (let y = 0; y < HASH_INPUT; y += 1) {
        const vertical = COSINES[v * HASH_INPUT + y] as number
        for (let x = 0; x < HASH_INPUT; x += 1) {
          sum +=
            (grey[y * HASH_INPUT + x] as number) *
            vertical *
            (COSINES[u * HASH_INPUT + x] as number)
        }
      }
      waves.push(sum)
    }
  }
  // The first value is only the overall brightness.
  const sorted = waves.slice(1).sort((a, b) => a - b)
  const median = sorted[31] as number
  return toHex(waves.map((wave, index) => index > 0 && wave > median))
}

/** dHash: keeps whether each point is brighter than the one to its left. */
function getDifferenceHash(pixels: Uint8ClampedArray): string {
  const columns = HASH_SIDE + 1
  const grey = shrink(pixels, columns, HASH_SIDE)
  const bits: boolean[] = []
  for (let y = 0; y < HASH_SIDE; y += 1) {
    for (let x = 0; x < HASH_SIDE; x += 1) {
      bits.push((grey[y * columns + x + 1] as number) > (grey[y * columns + x] as number))
    }
  }
  return toHex(bits)
}

function toHex(bits: readonly boolean[]): string {
  let hex = ''
  for (let index = 0; index < bits.length; index += 4) {
    const digit = bits.slice(index, index + 4).reduce((sum, bit) => sum * 2 + Number(bit), 0)
    hex += digit.toString(16)
  }
  return hex
}

function getContrast(grey: Float64Array): number {
  const mean = grey.reduce((sum, value) => sum + value, 0) / grey.length
  return Math.sqrt(grey.reduce((sum, value) => sum + (value - mean) ** 2, 0) / grey.length)
}

export function createFingerprint(
  pixels: Uint8ClampedArray,
  { format, width, height }: { format: ImageFormat; width: number; height: number },
): ImageFingerprint {
  return {
    version: FINGERPRINT_VERSION,
    format,
    width,
    height,
    perceptualHash: getPerceptualHash(pixels),
    differenceHash: getDifferenceHash(pixels),
    contrast: Math.round(getContrast(shrink(pixels, HASH_INPUT, HASH_INPUT)) * 10) / 10,
  }
}

/** Half the sample in each direction, without transparency. */
export function createSketch(pixels: Uint8ClampedArray): Uint8Array {
  const rgb = new Uint8Array(SKETCH_SIZE * SKETCH_SIZE * 3)
  const row = SAMPLE_SIZE * 4
  for (let y = 0; y < SKETCH_SIZE; y += 1) {
    for (let x = 0; x < SKETCH_SIZE; x += 1) {
      const from = y * 2 * row + x * 8
      for (let channel = 0; channel < 3; channel += 1) {
        const at = from + channel
        rgb[(y * SKETCH_SIZE + x) * 3 + channel] =
          ((pixels[at] as number) +
            (pixels[at + 4] as number) +
            (pixels[at + row] as number) +
            (pixels[at + row + 4] as number) +
            2) >>
          2
      }
    }
  }
  return rgb
}
