import { readFileMetadata } from '@/adapters/local/file-metadata'
import { ScanError, type ScanEvent, type ScanOptions } from '@/core/scanner/scan-types'
import type { ScanIssue, ScanIssueReason } from '@/types'

/** Metadata requests in flight at once. Large folders are slow one file at a time. */
const METADATA_BATCH_SIZE = 32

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
  { scanId, signal }: ScanOptions,
): AsyncGenerator<ScanEvent, void, undefined> {
  const stack: PendingDirectory[] = [{ handle: root, path: '', depth: 0 }]

  for (let directory = stack.pop(); directory; directory = stack.pop()) {
    if (signal.aborted) return
    yield { type: 'directory', path: directory.path || root.name }

    const subdirectories: PendingDirectory[] = []
    // Guards against an entry being listed twice while the folder is changing.
    const seenNames = new Set<string>()
    let batch: PendingFile[] = []

    try {
      for await (const entry of directory.handle.values()) {
        if (signal.aborted) return
        if (seenNames.has(entry.name)) continue
        seenNames.add(entry.name)

        const path = directory.path ? `${directory.path}/${entry.name}` : entry.name
        if (entry.kind === 'file') {
          batch.push({ handle: entry, path })
          if (batch.length === METADATA_BATCH_SIZE) {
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
      yield issueEvent(directory.path, 'directory', toReason(error))
    }

    // Files listed before an error are still valid, so finish them either way.
    if (signal.aborted) return
    yield* readBatch(root, batch, scanId)
    stack.push(...subdirectories.reverse())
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
    if (pending) yield issueEvent(pending.path, 'file', toReason(result.reason))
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
  if (toReason(cause) !== 'permission-denied') return
  if ((await root.queryPermission({ mode: 'read' })) === 'granted') return
  throw new ScanError(
    `Permission to read "${root.name}" was withdrawn, so the scan stopped. Select the folder again to restart it.`,
    { cause },
  )
}

function issueEvent(path: string, entry: ScanIssue['entry'], reason: ScanIssueReason): ScanEvent {
  return { type: 'issue', issue: { path, entry, reason } }
}

function toReason(error: unknown): ScanIssueReason {
  const name = error instanceof Error || error instanceof DOMException ? error.name : null
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'permission-denied'
    case 'NotFoundError':
      return 'not-found'
    default:
      return 'unreadable'
  }
}
