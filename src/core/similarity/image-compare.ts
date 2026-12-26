import { SKETCH_SIZE } from '@/core/similarity/image-fingerprint'
import type { ImageComparison, ImageSketch, Region } from '@/core/similarity/image-types'

const WHOLE: Region = { x: 0, y: 0, width: 1, height: 1 }

/** The pictures are compared in overlapping squares of this many points. */
const WINDOW = 8
const STEP = 4
/** Keeps noise in even areas from counting as a difference. */
const NOISE = 60
/** Contrast inside a square from which on it counts fully, and what an even one counts. */
const CLEAR_DETAIL = 12
const EVEN_AREA_WEIGHT = 0.02
/** Below this, the shapes inside a square have nothing to do with each other. */
const MATCHING = 0.55

/** A crop is searched only if the pictures don't fit as they are. */
const FITS_AS_IS = 0.9
const MIN_CROP = 0.7
const ROUGH_STEP = 0.05
/** Agreement of a rough search from which on it pays to look closer. */
const WORTH_A_LOOK = 0.7

/** One part of a sketch, stretched to a square. Brightness, and red and blue apart from it. */
interface Planes {
  grey: Float32Array
  red: Float32Array
  blue: Float32Array
}

function cut({ rgb }: ImageSketch, region: Region, size: number): Planes {
  const planes = {
    grey: new Float32Array(size * size),
    red: new Float32Array(size * size),
    blue: new Float32Array(size * size),
  }
  const read = (x: number, y: number, channel: number) =>
    rgb[(y * SKETCH_SIZE + x) * 3 + channel] as number
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = clamp((region.x + ((column + 0.5) / size) * region.width) * SKETCH_SIZE - 0.5)
      const y = clamp((region.y + ((row + 0.5) / size) * region.height) * SKETCH_SIZE - 0.5)
      const left = Math.floor(x)
      const top = Math.floor(y)
      const right = Math.min(left + 1, SKETCH_SIZE - 1)
      const bottom = Math.min(top + 1, SKETCH_SIZE - 1)
      const blend = (channel: number) => {
        const upper =
          read(left, top, channel) * (1 - (x - left)) + read(right, top, channel) * (x - left)
        const lower =
          read(left, bottom, channel) * (1 - (x - left)) + read(right, bottom, channel) * (x - left)
        return upper * (1 - (y - top)) + lower * (y - top)
      }
      const [r, g, b] = [blend(0), blend(1), blend(2)]
      const grey = 0.299 * r + 0.587 * g + 0.114 * b
      const at = row * size + column
      planes.grey[at] = grey
      planes.red[at] = r - grey
      planes.blue[at] = b - grey
    }
  }
  return planes
}

const clamp = (value: number) => Math.min(SKETCH_SIZE - 1, Math.max(0, value))

/** Like SSIM without its brightness part: are the same shapes at the same place? */
function compareWindow(a: Float32Array, b: Float32Array, size: number, x: number, y: number) {
  let sumA = 0
  let sumB = 0
  let squareA = 0
  let squareB = 0
  let product = 0
  for (let row = y; row < y + WINDOW; row += 1) {
    for (let column = x; column < x + WINDOW; column += 1) {
      const valueA = a[row * size + column] as number
      const valueB = b[row * size + column] as number
      sumA += valueA
      sumB += valueB
      squareA += valueA * valueA
      squareB += valueB * valueB
      product += valueA * valueB
    }
  }
  const count = WINDOW * WINDOW
  const covariance = product / count - (sumA / count) * (sumB / count)
  const variances = (squareA + squareB) / count - (sumA / count) ** 2 - (sumB / count) ** 2
  return {
    likeness: Math.max(0, (2 * covariance + NOISE) / (variances + NOISE)),
    brightness: (sumB - sumA) / count,
    detail: Math.sqrt(Math.max(0, variances)),
  }
}

interface Fit {
  likeness: number
  brightness: number
  changedArea: number
  changedRegion: Region | null
}

function measure(a: Planes, b: Planes, size: number): Fit {
  let total = 0
  let weights = 0
  let brightness = 0
  let count = 0
  const windows: { x: number; y: number; likeness: number; brightness: number }[] = []
  for (let y = 0; y + WINDOW <= size; y += STEP) {
    for (let x = 0; x + WINDOW <= size; x += STEP) {
      const result = compareWindow(a.grey, b.grey, size, x, y)
      windows.push({ x, y, ...result })
      // Even areas say nothing: all slides with a white background would look alike.
      const weight = Math.max(EVEN_AREA_WEIGHT, Math.min(1, result.detail / CLEAR_DETAIL))
      total += result.likeness * weight
      weights += weight
      brightness += result.brightness
      count += 1
    }
  }
  const averageBrightness = brightness / count
  const changed = windows.filter(
    (window) => window.likeness < MATCHING || Math.abs(window.brightness - averageBrightness) > 40,
  )
  return {
    likeness: total / weights,
    // Only where the shapes agree. A white caption doesn't make the picture itself brighter.
    brightness: getAverage(windows.filter((window) => !changed.includes(window))) / 255,
    changedArea: changed.length / count,
    changedRegion: changed.length > 0 ? enclose(changed, size) : null,
  }
}

function getAverage(windows: readonly { brightness: number }[]): number {
  return windows.reduce((sum, { brightness }) => sum + brightness, 0) / Math.max(1, windows.length)
}

function enclose(windows: readonly { x: number; y: number }[], size: number): Region {
  const left = Math.min(...windows.map(({ x }) => x))
  const top = Math.min(...windows.map(({ y }) => y))
  const right = Math.max(...windows.map(({ x }) => x)) + WINDOW
  const bottom = Math.max(...windows.map(({ y }) => y)) + WINDOW
  return {
    x: left / size,
    y: top / size,
    width: (right - left) / size,
    height: (bottom - top) / size,
  }
}

function averageDistance(a: Float32Array, b: Float32Array): number {
  let sum = 0
  for (let index = 0; index < a.length; index += 1)
    sum += Math.abs((a[index] as number) - (b[index] as number))
  return sum / a.length
}

/** Brightness of a region at a few points only. Enough to find a place, not to judge it. */
function glance({ rgb }: ImageSketch, region: Region, size: number): Float32Array {
  const grey = new Float32Array(size * size)
  for (let row = 0; row < size; row += 1) {
    const y = Math.floor((region.y + ((row + 0.5) / size) * region.height) * SKETCH_SIZE)
    for (let column = 0; column < size; column += 1) {
      const x = Math.floor((region.x + ((column + 0.5) / size) * region.width) * SKETCH_SIZE)
      const at = (clamp(y) * SKETCH_SIZE + clamp(x)) * 3
      grey[row * size + column] =
        0.299 * (rgb[at] as number) +
        0.587 * (rgb[at + 1] as number) +
        0.114 * (rgb[at + 2] as number)
    }
  }
  return grey
}

interface Search {
  size: number
  step: number
  heights: readonly [from: number, to: number]
  /** Looks only near this place, if there is one. */
  near: Region | null
}

function searchCrop(whole: ImageSketch, part: ImageSketch, search: Search) {
  const { size, step, heights, near } = search
  const target = glance(part, WHOLE, size)
  const shape = part.aspect / whole.aspect
  let best: { region: Region; score: number } | null = null
  for (let height = heights[1]; height >= heights[0] - 0.001; height -= step) {
    const width = height * shape
    if (width > 1.02 || width < MIN_CROP) continue
    const region = { width: Math.min(1, width), height }
    const [left, right] = getRange(near?.x, 1 - region.width)
    const [top, bottom] = getRange(near?.y, 1 - region.height)
    for (let y = top; y <= bottom + 0.001; y += step) {
      for (let x = left; x <= right + 0.001; x += step) {
        const candidate = { x, y, ...region }
        const score = correlate(glance(whole, candidate, size), target)
        if (!best || score > best.score) best = { region: candidate, score }
      }
    }
  }
  return best
}

function getRange(near: number | undefined, end: number): readonly [number, number] {
  if (near === undefined) return [0, end]
  return [Math.max(0, near - ROUGH_STEP), Math.min(end, near + ROUGH_STEP)]
}

/** The part of `whole` that looks most like `part`. Null if there is none. */
function findCrop(whole: ImageSketch, part: ImageSketch): Region | null {
  const rough = searchCrop(whole, part, {
    size: 16,
    step: ROUGH_STEP,
    heights: [MIN_CROP, 1],
    near: null,
  })
  if (!rough || rough.score < WORTH_A_LOOK) return null
  const { region } = rough
  const fine = searchCrop(whole, part, {
    size: 32,
    step: 0.0125,
    heights: [
      Math.max(MIN_CROP, region.height - ROUGH_STEP),
      Math.min(1, region.height + ROUGH_STEP),
    ],
    near: region,
  })
  return fine?.region ?? null
}

/** Agreement of two lists of numbers from -1 to 1, whatever their brightness and contrast. */
function correlate(a: Float32Array, b: Float32Array): number {
  const count = a.length
  let sumA = 0
  let sumB = 0
  for (let index = 0; index < count; index += 1) {
    sumA += a[index] as number
    sumB += b[index] as number
  }
  let product = 0
  let squareA = 0
  let squareB = 0
  for (let index = 0; index < count; index += 1) {
    const valueA = (a[index] as number) - sumA / count
    const valueB = (b[index] as number) - sumB / count
    product += valueA * valueB
    squareA += valueA * valueA
    squareB += valueB * valueB
  }
  return product / Math.sqrt(squareA * squareB || 1)
}

/** Looks closely at two pictures and says in which way they differ. */
export function compareSketches(first: ImageSketch, second: ImageSketch): ImageComparison {
  const direct = compareRegions(first, WHOLE, second, WHOLE)
  if (direct.likeness >= FITS_AS_IS) return { ...direct, crop: null }

  const inFirst = findCrop(first, second)
  const inSecond = findCrop(second, first)
  const crops: ImageComparison[] = []
  if (inFirst) {
    const fit = compareRegions(first, inFirst, second, WHOLE)
    crops.push({ ...fit, crop: { of: 'first', region: inFirst } })
  }
  if (inSecond) {
    const fit = compareRegions(first, WHOLE, second, inSecond)
    crops.push({ ...fit, crop: { of: 'second', region: inSecond } })
  }
  const [best] = crops.sort((a, b) => b.likeness - a.likeness)
  // Moving a picture about always helps a little, so a crop has to fit clearly better.
  return best && best.likeness > direct.likeness + 0.1 ? best : { ...direct, crop: null }
}

function compareRegions(
  first: ImageSketch,
  firstRegion: Region,
  second: ImageSketch,
  secondRegion: Region,
): Omit<ImageComparison, 'crop'> {
  const a = cut(first, firstRegion, SKETCH_SIZE)
  const b = cut(second, secondRegion, SKETCH_SIZE)
  const { changedRegion, ...fit } = measure(a, b, SKETCH_SIZE)
  return {
    ...fit,
    colour: (averageDistance(a.red, b.red) + averageDistance(a.blue, b.blue)) / 2 / 128,
    changedRegion: changedRegion && {
      x: firstRegion.x + changedRegion.x * firstRegion.width,
      y: firstRegion.y + changedRegion.y * firstRegion.height,
      width: changedRegion.width * firstRegion.width,
      height: changedRegion.height * firstRegion.height,
    },
  }
}
