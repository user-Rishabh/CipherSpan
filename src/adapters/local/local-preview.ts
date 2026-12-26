import { openLocalFile } from '@/adapters/local/open-file'
import { classifyFileError, type FileErrorReason } from '@/core/file-errors'
import { getPreviewFormat, type PreviewFormat } from '@/lib/preview'
import type { FileNode } from '@/types'

const MIB = 1024 * 1024
/** An image has to be decoded completely, even for a small picture of it. */
const MAX_THUMBNAIL_BYTES = 25 * MIB
const MAX_IMAGE_BYTES = 100 * MIB
const MAX_TEXT_BYTES = 64 * 1024
const THUMBNAIL_WIDTH = 160
/** Decoding takes memory, so only a few images are open at the same time. */
const MAX_PARALLEL = 2

export type LocalPreview =
  | {
      status: 'ready'
      /** Points to the file on disk. The browser reads the parts it needs. */
      content: { kind: Exclude<PreviewFormat['kind'], 'text'>; blob: Blob } | TextContent
      /** The file is not the one that was scanned any more. */
      hasChanged: boolean
    }
  | { status: 'unsupported' | 'too-large' }
  | { status: 'failed'; reason: FileErrorReason }

interface TextContent {
  kind: 'text'
  text: string
  isCut: boolean
}

/** Opens a scanned file for viewing. Contents stay in this browser. */
export async function openLocalPreview(node: FileNode): Promise<LocalPreview> {
  const format = getPreviewFormat(node.extension)
  if (!format) return { status: 'unsupported' }
  try {
    const file = await openLocalFile(node)
    const hasChanged =
      file.size !== node.sizeBytes ||
      (node.modifiedAt !== null && file.lastModified !== Date.parse(node.modifiedAt))
    if (format.kind === 'text') {
      const text = await file.slice(0, MAX_TEXT_BYTES).text()
      return {
        status: 'ready',
        content: { kind: 'text', text, isCut: file.size > MAX_TEXT_BYTES },
        hasChanged,
      }
    }
    if (format.kind === 'image' && file.size > MAX_IMAGE_BYTES) return { status: 'too-large' }
    // A slice doesn't copy the file. It only gives it a type that can't run as a web page.
    const blob = file.slice(0, file.size, format.mimeType)
    return { status: 'ready', content: { kind: format.kind, blob }, hasChanged }
  } catch (error) {
    return { status: 'failed', reason: classifyFileError(error) }
  }
}

/** Kept only as long as the scan that the files belong to. */
const thumbnails = new WeakMap<FileNode, Promise<string | null>>()
const waiting: (() => void)[] = []
let running = 0

/** A small picture of a local image. Null if there is none. */
export function getLocalThumbnail(node: FileNode): Promise<string | null> {
  const known = thumbnails.get(node)
  if (known) return known
  const isSuitable =
    getPreviewFormat(node.extension)?.kind === 'image' &&
    (node.sizeBytes ?? Infinity) <= MAX_THUMBNAIL_BYTES
  const thumbnail = isSuitable
    ? inTurn(() => createThumbnail(node)).catch(() => null)
    : Promise.resolve(null)
  thumbnails.set(node, thumbnail)
  return thumbnail
}

async function inTurn<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve))
  running += 1
  try {
    return await task()
  } finally {
    running -= 1
    waiting.shift()?.()
  }
}

async function createThumbnail(node: FileNode): Promise<string | null> {
  const bitmap = await createImageBitmap(await openLocalFile(node), {
    resizeWidth: THUMBNAIL_WIDTH,
    resizeQuality: 'medium',
  })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
    return canvas.toDataURL('image/webp', 0.8)
  } finally {
    bitmap.close()
  }
}
