import type { ImageFormat } from '@/core/similarity/image-types'

export interface ImageHeader {
  format: ImageFormat
  /** As stored, before any rotation that the file asks for. */
  width: number
  height: number
  isAnimated: boolean
}

/** Headers with colour profiles and embedded previews can be long, but not longer than this. */
export const MAX_HEADER_BYTES = 1024 * 1024

/**
 * Reads the type and dimensions from the beginning of a file, without decoding the picture. That
 * way a small file that claims to be a gigantic picture is refused before it takes any memory.
 * Null if the contents are none of the supported types, whatever the file is called.
 */
export function readImageHeader(bytes: Uint8Array): ImageHeader | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  try {
    const header = readPng(view) ?? readJpeg(view) ?? readWebp(view)
    return header && header.width > 0 && header.height > 0 ? header : null
  } catch (error) {
    // Reading past the end: the file is cut off.
    if (error instanceof RangeError) return null
    throw error
  }
}

const text = (view: DataView, offset: number, length: number) =>
  String.fromCharCode(...Array.from({ length }, (_, index) => view.getUint8(offset + index)))

function readPng(view: DataView): ImageHeader | null {
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) return null
  if (text(view, 12, 4) !== 'IHDR') return null
  return {
    format: 'png',
    width: view.getUint32(16),
    height: view.getUint32(20),
    isAnimated: hasAnimationChunk(view),
  }
}

/** The chunk that announces an animation comes before the first picture data. */
function hasAnimationChunk(view: DataView): boolean {
  for (let offset = 8; offset + 8 <= view.byteLength;) {
    const type = text(view, offset + 4, 4)
    if (type === 'acTL') return true
    if (type === 'IDAT' || type === 'IEND') return false
    offset += view.getUint32(offset) + 12
  }
  return false
}

function readJpeg(view: DataView): ImageHeader | null {
  if (view.getUint16(0) !== 0xffd8) return null
  for (let offset = 2; ;) {
    if (view.getUint8(offset) !== 0xff) return null
    const marker = view.getUint8(offset + 1)
    // Fill bytes may come before a marker.
    if (marker === 0xff) {
      offset += 1
      continue
    }
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrame) {
      return {
        format: 'jpeg',
        height: view.getUint16(offset + 5),
        width: view.getUint16(offset + 7),
        isAnimated: false,
      }
    }
    // Picture data or the end, without a frame before it.
    if (marker === 0xda || marker === 0xd9) return null
    const length = view.getUint16(offset + 2)
    if (length < 2) return null
    offset += 2 + length
  }
}

function readWebp(view: DataView): ImageHeader | null {
  if (text(view, 0, 4) !== 'RIFF' || text(view, 8, 4) !== 'WEBP') return null
  const read24 = (offset: number) =>
    view.getUint16(offset, true) | (view.getUint8(offset + 2) << 16)
  switch (text(view, 12, 4)) {
    case 'VP8X':
      return {
        format: 'webp',
        width: read24(24) + 1,
        height: read24(27) + 1,
        isAnimated: (view.getUint8(20) & 0b10) !== 0,
      }
    case 'VP8 ':
      if (read24(23) !== 0x2a019d) return null
      return {
        format: 'webp',
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
        isAnimated: false,
      }
    case 'VP8L': {
      if (view.getUint8(20) !== 0x2f) return null
      const bits = view.getUint32(21, true)
      return {
        format: 'webp',
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
        isAnimated: false,
      }
    }
    default:
      return null
  }
}
