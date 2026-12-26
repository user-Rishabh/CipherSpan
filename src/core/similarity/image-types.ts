export type ImageFormat = 'jpeg' | 'png' | 'webp'

/** Raised whenever a fingerprint would come out differently, so that saved ones are not used. */
export const FINGERPRINT_VERSION = 1

/**
 * What is remembered about how a picture looks. A few numbers: no picture can be made from it.
 * It never says that two files are the same. Only the exact comparison can do that.
 */
export interface ImageFingerprint {
  version: number
  format: ImageFormat
  /** In pixels, as shown: a photo that is stored sideways counts as upright. */
  width: number
  height: number
  /** 64 bits each, as 16 hexadecimal digits. */
  perceptualHash: string
  differenceHash: string
  /** Contrast from 0 to 128. Pictures with next to none look alike without being related. */
  contrast: number
}

/** A picture scaled to a small square, for a closer look at two of them. Never saved. */
export interface ImageSketch {
  /** Three bytes for each of `SKETCH_SIZE` x `SKETCH_SIZE` points. */
  rgb: Uint8Array
  /** Width divided by height of the original. */
  aspect: number
}

/** Why a picture can't take part in the comparison. */
export type ImageProblem =
  | 'unsupported-format'
  | 'too-large'
  | 'damaged'
  | 'animated'
  /** One colour, or almost. There is nothing that could be compared. */
  | 'too-plain'
  | 'changed'
  | 'permission-denied'
  | 'not-found'
  | 'unreadable'
  /** It took too long, or the browser gave up on it. */
  | 'failed'

export class ImageError extends Error {
  override name = 'ImageError'
  readonly problem: ImageProblem

  constructor(problem: ImageProblem, options?: ErrorOptions) {
    super(problem, options)
    this.problem = problem
  }
}

/** Part of a picture, in fractions of its width and height. */
export interface Region {
  x: number
  y: number
  width: number
  height: number
}

export interface ImageComparison {
  /** How much of the picture has the same shapes at the same places, from 0 to 1. */
  likeness: number
  /** Average difference of brightness, from -1 (second is darker) to 1. */
  brightness: number
  /** Average difference of the colours besides brightness, from 0 to 1. */
  colour: number
  /** Share of the area in which the pictures differ clearly, from 0 to 1. */
  changedArea: number
  /** Encloses those places in the first picture. Null if there are none, or all over. */
  changedRegion: Region | null
  /** Set if one picture shows only a part of the other. */
  crop: { of: 'first' | 'second'; region: Region } | null
}

const SUPPORTED = new Set(['jpg', 'jpeg', 'png', 'webp'])

/** Pictures that can be compared by how they look. Their size says nothing about that. */
export function isComparablePicture({ extension }: { extension: string | null }): boolean {
  return extension !== null && SUPPORTED.has(extension)
}
