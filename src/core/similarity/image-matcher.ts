import type { ImageComparison, ImageFingerprint } from '@/core/similarity/image-types'

/**
 * Bits in which the hashes of two related pictures may differ. Generous, because this step only
 * picks the pairs for the closer look. Measured on 1,000 photos: 2 in 10,000 unrelated pairs pass.
 */
const MAX_BITS_OF_ONE = 10
const MAX_BITS_OF_BOTH = 36
/** Cropping changes the shape of a picture, but not beyond this. */
const MAX_SHAPE_RATIO = 1.35

/** From here on, two pictures are shown as similar. No unrelated photo reached 0.55 in tests. */
export const SIMILAR_LIKENESS = 0.8
/** Below this they are unrelated. In between, only a person can tell. */
export const POSSIBLE_LIKENESS = 0.6

export type LikenessLevel = 'similar' | 'unverified' | 'different'

export function getLevel({ likeness }: Pick<ImageComparison, 'likeness'>): LikenessLevel {
  if (likeness >= SIMILAR_LIKENESS) return 'similar'
  return likeness >= POSSIBLE_LIKENESS ? 'unverified' : 'different'
}

/** Pairs of positions in the list that deserve a closer look, as one flat list of numbers. */
export function findCandidates(fingerprints: readonly ImageFingerprint[]): Uint32Array {
  const shapes = fingerprints.map(({ width, height }) => width / height)
  // Sorted by shape, each picture has to be compared only with the ones right after it.
  const order = shapes
    .map((_, index) => index)
    .sort((a, b) => (shapes[a] as number) - (shapes[b] as number))
  const hashes = new Uint32Array(order.length * 4)
  order.forEach((index, position) => {
    const fingerprint = fingerprints[index]
    if (!fingerprint) return
    const { perceptualHash, differenceHash } = fingerprint
    hashes[position * 4] = parseInt(perceptualHash.slice(0, 8), 16)
    hashes[position * 4 + 1] = parseInt(perceptualHash.slice(8), 16)
    hashes[position * 4 + 2] = parseInt(differenceHash.slice(0, 8), 16)
    hashes[position * 4 + 3] = parseInt(differenceHash.slice(8), 16)
  })

  const pairs: number[] = []
  for (let a = 0; a < order.length; a += 1) {
    const first = order[a] ?? 0
    const limit = (shapes[first] as number) * MAX_SHAPE_RATIO
    for (let b = a + 1; b < order.length; b += 1) {
      const second = order[b] ?? 0
      if ((shapes[second] as number) > limit) break
      const perceptual = countBits(hashes, a * 4, b * 4)
      const difference = countBits(hashes, a * 4 + 2, b * 4 + 2)
      if (
        perceptual <= MAX_BITS_OF_ONE ||
        difference <= MAX_BITS_OF_ONE ||
        perceptual + difference <= MAX_BITS_OF_BOTH
      ) {
        pairs.push(first, second)
      }
    }
  }
  return Uint32Array.from(pairs)
}

/** Bits that differ between two hashes of two numbers each. */
function countBits(hashes: Uint32Array, a: number, b: number): number {
  return (
    ones((hashes[a] as number) ^ (hashes[b] as number)) +
    ones((hashes[a + 1] as number) ^ (hashes[b + 1] as number))
  )
}

function ones(value: number): number {
  let rest = value - ((value >>> 1) & 0x55555555)
  rest = (rest & 0x33333333) + ((rest >>> 2) & 0x33333333)
  return (((rest + (rest >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}
