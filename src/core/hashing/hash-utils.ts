import { createMD5, createSHA256, type IHasher } from 'hash-wasm'

import type { ContentHashes, FileNode } from '@/types'

/** Larger chunks mean fewer reads but more memory per worker. */
export const DEFAULT_CHUNK_SIZE = 4 * 1024 * 1024

const MAX_WORKERS = 4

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
  while (offset < blob.size) {
    const end = Math.min(offset + chunkSize, blob.size)
    const chunk = new Uint8Array(await blob.slice(offset, end).arrayBuffer())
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

/** Leaves a core for the interface, and stays low because disks favour few readers. */
export function getDefaultConcurrency(cores: number | undefined): number {
  return Math.min(MAX_WORKERS, Math.max(1, (cores ?? 2) - 1))
}

/** Whether a file differs from its scan record. Details the source lacks are not compared. */
export function hasChangedSinceScan(node: FileNode, file: File): boolean {
  if (node.sizeBytes !== null && node.sizeBytes !== file.size) return true
  return (
    node.modifiedAt !== null && node.modifiedAt !== new Date(file.lastModified).toISOString()
  )
}
