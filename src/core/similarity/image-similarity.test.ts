import { describe, expect, it } from 'vitest'

import { compareSketches } from '@/core/similarity/image-compare'
import { createFingerprint, createSketch } from '@/core/similarity/image-fingerprint'
import { findCandidates, getLevel } from '@/core/similarity/image-matcher'
import { drawPicture, type FakePicture } from '@/test/fake-images'

function look(picture: FakePicture) {
  const { width = 1200, height = 900, format = 'jpeg' } = picture
  const pixels = drawPicture(picture)
  return {
    fingerprint: createFingerprint(pixels, { format, width, height }),
    sketch: { rgb: createSketch(pixels), aspect: width / height },
  }
}

/** Both steps, as the app takes them. */
function check(first: FakePicture, second: FakePicture) {
  const [a, b] = [look(first), look(second)]
  const isCandidate = findCandidates([a.fingerprint, b.fingerprint]).length > 0
  const comparison = compareSketches(a.sketch, b.sketch)
  return { ...comparison, level: isCandidate ? getLevel(comparison) : 'different' }
}

const SEEDS = [1, 2, 3, 4, 5]

describe('pictures that belong together', () => {
  it.each<[string, Partial<FakePicture>]>([
    ['resized', { width: 300, height: 225 }],
    ['saved with strong compression', { noise: 30 }],
    ['in another format', { format: 'webp', noise: 4 }],
    ['brighter', { brighter: 25 }],
    ['black and white', { isGrey: true }],
    ['with a caption', { bar: 0.08 }],
    ['slightly stretched', { width: 1200, height: 1000 }],
    ['cut by 5% at each side', { crop: 0.05, width: 1080, height: 810 }],
  ])('finds one that is %s', (_, change) => {
    for (const seed of SEEDS) expect(check({ seed }, { seed, ...change }).level).toBe('similar')
  })

  it('says what is different', () => {
    const seed = 2
    expect(check({ seed }, { seed, noise: 10 })).toMatchObject({ changedArea: 0, crop: null })

    const captioned = check({ seed }, { seed, bar: 0.1 })
    expect(captioned.changedArea).toBeGreaterThan(0.05)
    expect(captioned.changedArea).toBeLessThan(0.2)
    expect(captioned.changedRegion?.y).toBeGreaterThan(0.8)
    expect(Math.abs(captioned.brightness)).toBeLessThan(0.02)

    expect(check({ seed }, { seed, brighter: 30 }).brightness).toBeGreaterThan(0.05)
    expect(check({ seed }, { seed, brighter: -30 }).brightness).toBeLessThan(-0.05)
    const grey = check({ seed }, { seed, isGrey: true })
    expect(grey.colour).toBeGreaterThan(check({ seed }, { seed, noise: 10 }).colour * 3)
  })

  it('finds the part that was cut out, in either order', () => {
    const whole: FakePicture = { seed: 3 }
    const part: FakePicture = { seed: 3, crop: 0.1, width: 960, height: 720 }
    const { crop } = check(whole, part)
    expect(crop?.of).toBe('first')
    expect(crop?.region.x).toBeCloseTo(0.1, 1)
    expect(crop?.region.width).toBeCloseTo(0.8, 1)
    expect(check(part, whole).crop?.of).toBe('second')
  })
})

describe('pictures that do not belong together', () => {
  it('keeps 780 pairs of different pictures apart', () => {
    const all = Array.from({ length: 40 }, (_, seed) => look({ seed: seed + 10 }))
    const levels: string[] = []
    for (const [index, a] of all.entries()) {
      for (const b of all.slice(0, index)) {
        levels.push(getLevel(compareSketches(a.sketch, b.sketch)))
      }
    }
    expect(levels).toHaveLength(780)
    expect(levels).not.toContain('similar')
    expect(levels).not.toContain('unverified')
  }, 60_000)

  it('does not call slides similar because they share an empty background', () => {
    const slide = (seed: number) => {
      const pixels = new Uint8ClampedArray(192 * 192 * 4).fill(255)
      const paint = (x: number, y: number, width: number, height: number) => {
        for (let row = y; row < y + height; row += 1) {
          for (let column = x; column < x + width; column += 1) {
            pixels.fill(40, (row * 192 + column) * 4, (row * 192 + column) * 4 + 3)
          }
        }
      }
      paint(0, 0, 192, 20)
      for (let line = 0; line < 6; line += 1) {
        const at = ((seed * 37 + line * 53) % 5) * 24
        paint(10 + at, 40 + line * 24, 30 + ((seed * 29 + line * 17) % 50), 8)
      }
      return { rgb: createSketch(pixels), aspect: 16 / 9 }
    }
    for (const [a, b] of [
      [1, 2],
      [2, 3],
      [3, 4],
    ] as const) {
      expect(getLevel(compareSketches(slide(a), slide(b)))).not.toBe('similar')
    }
  })
})

describe('findCandidates', () => {
  it('compares each pair once and never a picture with itself', () => {
    const { fingerprint } = look({ seed: 1 })
    const pairs = findCandidates([fingerprint, fingerprint, fingerprint])
    expect(pairs).toHaveLength(6)
    expect(
      [...pairs].every((_, index) => index % 2 === 1 || pairs[index] !== pairs[index + 1]),
    ).toBe(true)
  })

  it('leaves out pictures of a very different shape', () => {
    const { fingerprint } = look({ seed: 1 })
    expect(
      findCandidates([fingerprint, { ...fingerprint, width: 900, height: 1200 }]),
    ).toHaveLength(0)
  })

  it('handles 10,000 pictures in a few seconds', () => {
    let state = 7
    const hex = () => {
      state = Math.imul(state, 1_103_515_245) + 12_345
      return (state >>> 0).toString(16).padStart(8, '0')
    }
    const { fingerprint } = look({ seed: 1 })
    const many = Array.from({ length: 10_000 }, () => ({
      ...fingerprint,
      perceptualHash: hex() + hex(),
      differenceHash: hex() + hex(),
    }))
    const start = performance.now()
    findCandidates(many)
    expect(performance.now() - start).toBeLessThan(5_000)
  })
})
