import { SAMPLE_SIZE } from '@/core/similarity/image-fingerprint'
import { ImageError, type ImageFormat, type ImageProblem } from '@/core/similarity/image-types'
import {
  serveImages,
  type DecodedImage,
  type ImageWorkerScope,
} from '@/core/similarity/image-worker-host'
import type { CreateImageWorker, ImageWorkerLike } from '@/core/similarity/image-worker-types'

export interface FakePicture {
  /** Pictures with different seeds show different things. */
  seed: number
  width?: number
  height?: number
  format?: ImageFormat
  /** Added to every point. */
  brighter?: number
  /** Random disturbance of every point, as strong compression causes. */
  noise?: number
  isGrey?: boolean
  /** Fraction of the picture that is covered with a white bar, from the bottom. */
  bar?: number
  /** Fraction that is cut off at each side. */
  crop?: number
  /** One colour. */
  isPlain?: boolean
  problem?: ImageProblem
  /** Makes the content of a file unique, as a comment in a photo does. */
  note?: string
}

/** A repeatable series of numbers from 0 to 1. */
function createRandom(seed: number): () => number {
  let state = seed * 2_654_435_761
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Draws overlapping coloured discs on a gradient, always the same ones for a seed. */
export function drawPicture(picture: FakePicture): Uint8ClampedArray {
  const { seed, brighter = 0, noise = 0, isGrey, bar = 0, crop = 0, isPlain } = picture
  const random = createRandom(seed)
  const from = [random(), random(), random()]
  const to = [random(), random(), random()]
  const angle = random() * Math.PI
  const discs = Array.from({ length: 24 }, () => ({
    x: random(),
    y: random(),
    radius: 0.04 + random() * 0.14,
    colour: [random() * 255, random() * 255, random() * 255],
  }))
  const disturb = createRandom(seed + 1000)
  const pixels = new Uint8ClampedArray(SAMPLE_SIZE * SAMPLE_SIZE * 4)
  for (let row = 0; row < SAMPLE_SIZE; row += 1) {
    for (let column = 0; column < SAMPLE_SIZE; column += 1) {
      const x = crop + (column / SAMPLE_SIZE) * (1 - 2 * crop)
      const y = crop + (row / SAMPLE_SIZE) * (1 - 2 * crop)
      const blend = (Math.cos(angle) * x + Math.sin(angle) * y + 1) / 2.5
      const disc = discs.findLast((one) => Math.hypot(one.x - x, one.y - y) < one.radius)
      let colour =
        disc?.colour ??
        from.map((value, channel) => 255 * (value * (1 - blend) + (to[channel] ?? 0) * blend))
      if (isPlain) colour = [120, 130, 140]
      if (row >= SAMPLE_SIZE * (1 - bar)) colour = [255, 255, 255]
      const [red = 0, green = 0, blue = 0] = colour
      const grey = 0.299 * red + 0.587 * green + 0.114 * blue
      const at = (row * SAMPLE_SIZE + column) * 4
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[at + channel] =
          (isGrey ? grey : (colour[channel] ?? 0)) + brighter + (disturb() - 0.5) * noise
      }
      pixels[at + 3] = 255
    }
  }
  return pixels
}

/** The files of these tests hold a description of a picture instead of a picture. */
export const encodePicture = (picture: FakePicture): string => JSON.stringify(picture)

export async function decodePicture(blob: Blob): Promise<DecodedImage> {
  const text = await blob.text()
  if (!text.startsWith('{')) throw new ImageError('damaged')
  const picture = JSON.parse(text) as FakePicture
  if (picture.problem) throw new ImageError(picture.problem)
  return {
    format: picture.format ?? 'jpeg',
    width: picture.width ?? 1200,
    height: picture.height ?? 900,
    pixels: drawPicture(picture),
  }
}

export interface FakeImageWorker extends ImageWorkerLike {
  terminated: boolean
  received: string[]
}

/** Runs the real worker code on this thread, with messages delivered asynchronously. */
export function trackImageWorkers(
  /** Called before each task. Returning `crash` or `hang` makes the worker do that. */
  behave: (task: string, workerIndex: number) => 'work' | 'crash' | 'hang' = () => 'work',
): { workers: FakeImageWorker[]; createWorker: CreateImageWorker } {
  const workers: FakeImageWorker[] = []
  const createWorker = () => {
    const index = workers.length
    const scope: ImageWorkerScope = {
      onmessage: null,
      postMessage: (message) =>
        setImmediate(() => {
          if (!worker.terminated) worker.onmessage?.({ data: message } as MessageEvent)
        }),
    }
    const worker: FakeImageWorker = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      terminated: false,
      received: [],
      postMessage: (message) => {
        worker.received.push(message.task)
        const reaction = behave(message.task, index)
        if (reaction === 'crash') setImmediate(() => worker.onerror?.({} as ErrorEvent))
        if (reaction !== 'work') return
        setImmediate(() => {
          if (!worker.terminated) scope.onmessage?.({ data: message } as MessageEvent)
        })
      },
      terminate: () => {
        worker.terminated = true
      },
    }
    workers.push(worker)
    if (behave('start', index) === 'crash') setImmediate(() => worker.onerror?.({} as ErrorEvent))
    else serveImages(scope, decodePicture)
    return worker
  }
  return { workers, createWorker }
}
