import { readFileMetadata } from '@/adapters/local/file-metadata'
import { classifyFileError } from '@/core/file-errors'
import { getDeviceReadingProfile } from '@/core/hashing/hash-utils'
import { ScanError, type ScanEvent, type ScanOptions } from '@/core/scanner/scan-types'
import type { ScanIssue, ScanIssueReason } from '@/types'

/** The API does not mark links, so depth is the only sign of a link loop. */
export const MAX_DEPTH = 100

interface PendingDirectory {
  handle: FileSystemDirectoryHandle
  /** Empty for the root. */
  path: string
  depth: number
}

interface PendingFile {
  handle: FileSystemFileHandle
  path: string
}

/**
 * Walks a folder depth-first. It uses a stack rather than recursion, so the
 * nesting depth cannot exhaust the call stack.
 */
export async function* scanDirectory(
  root: FileSystemDirectoryHandle,
  { scanId, signal, batchSize }: ScanOptions,
): AsyncGenerator<ScanEvent, void, undefined> {
  const effectiveBatchSize =
    batchSize ??
    getDeviceReadingProfile(typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 4)
      .metadataBatchSize
  const stack: PendingDirectory[] = [{ handle: root, path: '', depth: 0 }]
  let batch: PendingFile[] = []

  for (let directory = stack.pop(); directory; directory = stack.pop()) {
    if (signal.aborted) return
    yield { type: 'directory', path: directory.path || root.name }

    const subdirectories: PendingDirectory[] = []
    // Guards against an entry being listed twice while the folder is changing.
    const seenNames = new Set<string>()

    try {
      for await (const entry of directory.handle.values()) {
        if (signal.aborted) return
        if (seenNames.has(entry.name)) continue
        seenNames.add(entry.name)

        const path = directory.path ? `${directory.path}/${entry.name}` : entry.name
        if (entry.kind === 'file') {
          batch.push({ handle: entry, path })
          if (batch.length >= effectiveBatchSize) {
            yield* readBatch(root, batch, scanId)
            batch = []
          }
        } else if (entry.kind === 'directory') {
          if (directory.depth < MAX_DEPTH) {
            subdirectories.push({ handle: entry, path, depth: directory.depth + 1 })
          } else {
            yield issueEvent(path, 'directory', 'too-deep')
          }
        } else {
          yield issueEvent(path, 'file', 'unsupported-entry')
        }
      }
    } catch (error) {
      if (error instanceof ScanError) throw error
      await assertRootReadable(root, error)
      if (directory.depth === 0) {
        throw new ScanError(
          `"${root.name}" couldn't be read. Check that the folder still exists, then select it again.`,
          { cause: error },
        )
      }
      yield issueEvent(directory.path, 'directory', classifyFileError(error))
    }

    if (signal.aborted) return
    stack.push(...subdirectories.reverse())
  }

  if (!signal.aborted && batch.length > 0) {
    yield* readBatch(root, batch, scanId)
  }
}

async function* readBatch(
  root: FileSystemDirectoryHandle,
  batch: readonly PendingFile[],
  scanId: string,
): AsyncGenerator<ScanEvent, void, undefined> {
  const results = await Promise.allSettled(
    batch.map(({ handle, path }) => readFileMetadata(handle, path, scanId)),
  )
  for (const [index, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      yield { type: 'file', file: result.value }
      continue
    }
    await assertRootReadable(root, result.reason)
    const pending = batch[index]
    if (pending) yield issueEvent(pending.path, 'file', classifyFileError(result.reason))
  }
}

/**
 * Tells one protected entry apart from access being withdrawn for the whole
 * folder. Without this, revoking permission would log an error for every
 * remaining file and still report the scan as completed.
 */
async function assertRootReadable(
  root: FileSystemDirectoryHandle,
  cause: unknown,
): Promise<void> {
  if (classifyFileError(cause) !== 'permission-denied') return
  if ((await root.queryPermission({ mode: 'read' })) === 'granted') return
  throw new ScanError(
    `Permission to read "${root.name}" was withdrawn, so the scan stopped. Select the folder again to restart it.`,
    { cause },
  )
}

function issueEvent(path: string, entry: ScanIssue['entry'], reason: ScanIssueReason): ScanEvent {
  return { type: 'issue', issue: { path, entry, reason } }
}
