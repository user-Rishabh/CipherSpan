import { createSHA256, type IHasher } from 'hash-wasm'

import { classifyFileError } from '@/core/file-errors'
import type { OpenFile } from '@/core/hashing/hash-types'
import { hashPartialBlob, hasChangedSinceScan } from '@/core/hashing/hash-utils'
import type { FileNode, HashFailureReason, HashOutcome } from '@/types'

/** 16 KB from the start and 16 KB from the end of each eligible file. */
export const PREFILTER_SLICE_BYTES = 16 * 1024

/** Files at or below 32 KB are read completely in one slice anyway, so skip pre-filtering. */
export const PREFILTER_MIN_BYTES = PREFILTER_SLICE_BYTES * 2

export interface PrefilterOptions {
  openFile: OpenFile
  /** Sizes present in Google Drive; local files matching these need full hashes. */
  otherSizes?: ReadonlySet<number>
  /** Files that must still proceed to full hashing regardless of pre-filter. */
  keepFull?: (file: FileNode) => boolean
  concurrency?: number
  createSha256?: () => Promise<IHasher>
  signal?: AbortSignal
}

export interface PrefilterResult {
  /** Files that must still be full-hashed (colliding partial digests or ineligible for pre-filter). */
  candidates: readonly FileNode[]
  /** IDs of local files proven unique by their 16 KB head + tail slice. */
  eliminatedIds: ReadonlySet<string>
  /** Outcomes for files that could not be read during pre-filtering. */
  failures: ReadonlyMap<string, HashOutcome>
  /** Already-opened File handles for candidates so full hashing avoids a redundant getFile(). */
  openedFiles: Map<string, File>
}

/**
 * Eliminates non-matching local same-size candidates by hashing 16 KB from the head and tail.
 * Partial fingerprints only rule out mismatches; full SHA-256 remains mandatory for duplicates.
 */
export async function prefilterByHeadTail(
  files: readonly FileNode[],
  {
    openFile,
    otherSizes,
    keepFull,
    concurrency = 4,
    createSha256 = createSHA256,
    signal,
  }: PrefilterOptions,
): Promise<PrefilterResult> {
  const passthrough: FileNode[] = []
  const eligible: FileNode[] = []

  for (const file of files) {
    const size = file.sizeBytes
    if (
      size === null ||
      size <= PREFILTER_MIN_BYTES ||
      otherSizes?.has(size) ||
      keepFull?.(file)
    ) {
      passthrough.push(file)
    } else {
      eligible.push(file)
    }
  }

  if (eligible.length < 2) {
    return {
      candidates: [...passthrough, ...eligible],
      eliminatedIds: new Set(),
      failures: new Map(),
      openedFiles: new Map(),
    }
  }

  const buckets = new Map<string, FileNode[]>()
  const failures = new Map<string, HashOutcome>()
  const openedById = new Map<string, File>()
  const lanes = Math.min(Math.max(1, concurrency), eligible.length)
  let next = 0

  async function runLane(): Promise<void> {
    const hasher = await createSha256()
    let processedInLane = 0
    while (!signal?.aborted && next < eligible.length) {
      const file = eligible[next]
      next += 1
      if (!file) break
      try {
        const blob = await openFile(file)
        if (hasChangedSinceScan(file, blob)) {
          failures.set(file.id, { status: 'failed', reason: 'changed' })
          continue
        }
        const digest = await hashPartialBlob(blob, hasher, PREFILTER_SLICE_BYTES)
        const key = `${file.sizeBytes}:${digest}`
        const group = buckets.get(key)
        if (group) group.push(file)
        else buckets.set(key, [file])
        openedById.set(file.id, blob)
      } catch (error) {
        failures.set(file.id, { status: 'failed', reason: toFailureReason(error) })
      }
      processedInLane += 1
      // Yield periodically so the UI remains responsive on mobile devices.
      if (processedInLane % 8 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
  }

  await Promise.all(Array.from({ length: lanes }, () => runLane()))

  const candidates = [...passthrough]
  const eliminatedIds = new Set<string>()
  const openedFiles = new Map<string, File>()
  for (const group of buckets.values()) {
    if (group.length > 1) {
      candidates.push(...group)
      for (const file of group) {
        const opened = openedById.get(file.id)
        if (opened) openedFiles.set(file.id, opened)
      }
    } else if (group[0]) {
      eliminatedIds.add(group[0].id)
    }
  }

  return { candidates, eliminatedIds, failures, openedFiles }
}

function toFailureReason(error: unknown): HashFailureReason {
  return error instanceof DOMException ? classifyFileError(error) : 'hash-error'
}
