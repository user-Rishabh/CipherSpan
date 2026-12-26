import { describe, expect, it } from 'vitest'

import { readImageHeader } from '@/core/similarity/image-header'

const ascii = (text: string) => [...text].map((letter) => letter.charCodeAt(0))
const u32 = (value: number) => [value >>> 24, (value >> 16) & 255, (value >> 8) & 255, value & 255]
const bytes = (...parts: (number | readonly number[])[]) => Uint8Array.from(parts.flat())

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const chunk = (type: string, data: readonly number[]) => [
  ...u32(data.length),
  ...ascii(type),
  ...data,
  ...u32(0),
]
const ihdr = (width: number, height: number) =>
  chunk('IHDR', [...u32(width), ...u32(height), 8, 6, 0, 0, 0])

const frame = (marker: number, width: number, height: number) => [
  ...[0xff, marker, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255],
  ...Array<number>(10).fill(0),
]
const segment = (marker: number, length: number) => [
  ...[0xff, marker, (length + 2) >> 8, (length + 2) & 255],
  ...Array<number>(length).fill(0xff),
]
const riff = (type: string, data: readonly number[]) =>
  bytes(ascii('RIFF'), [0, 0, 0, 0], ascii('WEBP'), ascii(type), [0, 0, 0, 0], data)

describe('readImageHeader', () => {
  it('reads PNG files and notices animations', () => {
    const idat = chunk('IDAT', [0])
    expect(readImageHeader(bytes(PNG, ihdr(640, 480), idat))).toEqual({
      format: 'png',
      width: 640,
      height: 480,
      isAnimated: false,
    })
    const animated = bytes(PNG, ihdr(640, 480), chunk('acTL', [0, 0, 0, 2]), idat)
    expect(readImageHeader(animated)?.isAnimated).toBe(true)
  })

  it.each([
    ['baseline', 0xc0],
    ['progressive', 0xc2],
  ])('reads %s JPEG files behind long photo details', (_, marker) => {
    const file = bytes(
      [0xff, 0xd8],
      segment(0xe1, 5000),
      segment(0xc4, 20),
      0xff,
      frame(marker, 4000, 3000),
    )
    expect(readImageHeader(file)).toMatchObject({ format: 'jpeg', width: 4000, height: 3000 })
  })

  it('reads all three kinds of WebP files', () => {
    const extended = riff('VP8X', [0b10, 0, 0, 0, 0xff, 0x03, 0, 0xff, 0x01, 0])
    expect(readImageHeader(extended)).toEqual({
      format: 'webp',
      width: 1024,
      height: 512,
      isAnimated: true,
    })
    const lossy = riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 0x80, 0x02, 0xe0, 0x01])
    expect(readImageHeader(lossy)).toMatchObject({ width: 640, height: 480, isAnimated: false })
    // 640 - 1 in the lower 14 bits, 480 - 1 in the next 14.
    const bits = 639 | (479 << 14)
    const lossless = riff('VP8L', [
      0x2f,
      ...[bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255],
    ])
    expect(readImageHeader(lossless)).toMatchObject({ width: 640, height: 480 })
  })

  it('finds a gigantic picture in a tiny file without opening it', () => {
    const bomb = bytes(PNG, ihdr(100_000, 100_000), chunk('IDAT', [0]))
    expect(readImageHeader(bomb)).toMatchObject({ width: 100_000, height: 100_000 })
  })

  it('refuses anything else, and never reads past the end', () => {
    const good = bytes(PNG, ihdr(640, 480), chunk('IDAT', [0]))
    expect(readImageHeader(bytes(ascii('<svg xmlns="http://www.w3.org/2000/svg">')))).toBeNull()
    expect(readImageHeader(bytes(ascii('GIF89a, which has frames')))).toBeNull()
    expect(readImageHeader(bytes(PNG, ihdr(0, 480), chunk('IDAT', [0])))).toBeNull()
    expect(readImageHeader(bytes([0xff, 0xd8], segment(0xe0, 14), [0xff, 0xda]))).toBeNull()
    for (let length = 0; length < 30; length += 1) {
      expect(() => readImageHeader(good.slice(0, length))).not.toThrow()
    }
    expect(readImageHeader(new Uint8Array())).toBeNull()
  })
})
