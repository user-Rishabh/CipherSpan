import { createMD5, createSHA256, type IHasher } from 'hash-wasm'

import type { ContentHashes, FileNode } from '@/types'

/** Larger chunks mean fewer reads but more memory per worker. */
export const DEFAULT_CHUNK_SIZE = 4 * 1024 * 1024

/** Smaller chunks on mobile/Android limit peak ArrayBuffer pressure across workers. */
export const MOBILE_CHUNK_SIZE = 2 * 1024 * 1024

const MAX_WORKERS = 4
const MAX_MOBILE_WORKERS = 2

export interface DeviceReadingProfile {
  concurrency: number
  chunkSize: number
  metadataBatchSize: number
}

export function isConstrainedDevice(
  env: { userAgent?: string; deviceMemory?: number } = typeof navigator !== 'undefined'
    ? {
        userAgent: navigator.userAgent,
        deviceMemory: (navigator as { deviceMemory?: number }).deviceMemory,
      }
    : {},
): boolean {
  const isMobile = /Android|Mobile|iPhone|iPad/i.test(env.userAgent ?? '')
  const lowMemory = typeof env.deviceMemory === 'number' && env.deviceMemory <= 4
  return isMobile || lowMemory
}

/**
 * Selects worker concurrency, chunk size, and metadata batch size for the current device.
 * Android Chrome and low-RAM devices use fewer workers and smaller batches to avoid SAF
 * Binder contention and GC/OOM pressure.
 */
export function getDeviceReadingProfile(
  cores: number | undefined,
  env?: { userAgent?: string; deviceMemory?: number },
): DeviceReadingProfile {
  if (isConstrainedDevice(env)) {
    return {
      concurrency: Math.min(MAX_MOBILE_WORKERS, Math.max(1, (cores ?? 2) - 1)),
      chunkSize: MOBILE_CHUNK_SIZE,
      metadataBatchSize: 16,
    }
  }
  return {
    concurrency: getDefaultConcurrency(cores),
    chunkSize: DEFAULT_CHUNK_SIZE,
    metadataBatchSize: 48,
  }
}

export interface Hashers {
  md5: IHasher
  sha256: IHasher
}

export async function createHashers(): Promise<Hashers> {
  const [md5, sha256] = await Promise.all([createMD5(), createSHA256()])
  return { md5, sha256 }
}

/**
 * Hashes the complete contents of a blob, holding one chunk in memory at a time.
 * Rejects rather than returning hashes if any byte could not be read.
 * The hashers hold state, so never share them between files hashed at the same time.
 */
export async function hashBlob(
  blob: Blob,
  hashers: Hashers,
  chunkSize: number,
  onProgress?: (bytesProcessed: number) => void,
): Promise<ContentHashes> {
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new RangeError('The chunk size must be a positive whole number of bytes')
  }

  const { md5, sha256 } = hashers
  // Also discards whatever an earlier, unfinished file left behind.
  md5.init()
  sha256.init()

  let offset = 0
  let pendingRead: Promise<ArrayBuffer> | null =
    blob.size > 0 ? blob.slice(0, Math.min(chunkSize, blob.size)).arrayBuffer() : null

  while (offset < blob.size && pendingRead) {
    const end = Math.min(offset + chunkSize, blob.size)
    const buffer = await pendingRead
    const nextEnd = Math.min(end + chunkSize, blob.size)
    // Overlap the next chunk's disk read with hashing the current chunk (at most 2 chunks in memory).
    pendingRead = end < blob.size ? blob.slice(end, nextEnd).arrayBuffer() : null

    const chunk = new Uint8Array(buffer)
    if (chunk.byteLength !== end - offset) {
      throw new DOMException('The file ended before its expected size', 'NotReadableError')
    }
    md5.update(chunk)
    sha256.update(chunk)
    offset = end
    onProgress?.(offset)
  }

  return { md5: md5.digest('hex'), sha256: sha256.digest('hex') }
}

/**
 * Computes a fast partial SHA-256 over the first and last `sliceBytes` of a blob.
 * Used only to eliminate non-matching same-size candidates; never to declare duplicates.
 */
export async function hashPartialBlob(
  blob: Blob,
  sha256: IHasher,
  sliceBytes: number,
): Promise<string> {
  sha256.init()
  const headSize = Math.min(sliceBytes, blob.size)
  const tailStart = Math.max(headSize, blob.size - sliceBytes)
  const [headBuf, tailBuf] = await Promise.all([
    blob.slice(0, headSize).arrayBuffer(),
    tailStart < blob.size ? blob.slice(tailStart, blob.size).arrayBuffer() : Promise.resolve(null),
  ])
  if (headBuf.byteLength !== headSize) {
    throw new DOMException('The file ended before its expected size', 'NotReadableError')
  }
  sha256.update(new Uint8Array(headBuf))
  if (tailBuf !== null) {
    if (tailBuf.byteLength !== blob.size - tailStart) {
      throw new DOMException('The file ended before its expected size', 'NotReadableError')
    }
    sha256.update(new Uint8Array(tailBuf))
  }
  return sha256.digest('hex')
}

/** Leaves a core for the interface, and stays low because disks favour few readers. */
export function getDefaultConcurrency(cores: number | undefined): number {
  return Math.min(MAX_WORKERS, Math.max(1, (cores ?? 2) - 1))
}

/** Whether a file differs from its scan record. Details the source lacks are not compared. */
export function hasChangedSinceScan(node: FileNode, file: File): boolean {
  if (node.sizeBytes !== null && node.sizeBytes !== file.size) return true
  return node.modifiedAt !== null && node.modifiedAt !== new Date(file.lastModified).toISOString()
}
