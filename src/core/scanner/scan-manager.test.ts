import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MAX_ISSUE_DETAILS, PUBLISH_INTERVAL_MS, ScanManager } from '@/core/scanner/scan-manager'
import { ScanError, type ScanEvent, type ScanRoot } from '@/core/scanner/scan-types'
import type { FileNode, ScanIssueReason } from '@/types'

function fileEvent(relativePath: string, sizeBytes = 100): ScanEvent {
  // The manager only reads these fields.
  return { type: 'file', file: { relativePath, sizeBytes } as FileNode }
}

function issueEvent(
  path: string,
  entry: 'file' | 'directory' = 'file',
  reason: ScanIssueReason = 'unreadable',
): ScanEvent {
  return { type: 'issue', issue: { path, entry, reason } }
}

function rootOf(events: readonly ScanEvent[], overrides: Partial<ScanRoot> = {}): ScanRoot {
  return {
    name: 'Photos',
    ensureAccess: async () => true,
    scan: async function* () {
      yield* events
    },
    ...overrides,
  }
}

/** A root whose events are released by the test, one at a time. */
function controlledRoot() {
  let release: ((event: ScanEvent | null) => void) | undefined
  let signal: AbortSignal | undefined
  const root = rootOf([], {
    scan: async function* (options) {
      signal = options.signal
      for (;;) {
        const event = await new Promise<ScanEvent | null>((resolve) => {
          release = resolve
        })
        if (!event) return
        yield event
      }
    },
  })
  return {
    root,
    send: async (event: ScanEvent | null) => {
      release?.(event)
      await vi.advanceTimersByTimeAsync(0)
    },
    isAborted: () => signal?.aborted,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ScanManager', () => {
  it('starts idle', () => {
    const { progress, root } = new ScanManager(async () => null).getState()
    expect(progress.status).toBe('idle')
    expect(root).toBeNull()
  })

  it('completes a scan with exact totals and a history entry', async () => {
    const manager = new ScanManager(async () =>
      rootOf([
        fileEvent('a.txt', 100),
        fileEvent('b.txt', 50),
        issueEvent('locked.txt'),
        issueEvent('private', 'directory', 'permission-denied'),
        issueEvent('link', 'file', 'unsupported-entry'),
      ]),
    )
    await manager.selectAndScan()

    const state = manager.getState()
    expect(state.progress).toMatchObject({
      status: 'completed',
      currentPath: null,
      filesDiscovered: 2,
      bytesDiscovered: 150,
      filesSkipped: 2,
      errorCount: 2,
    })
    expect(state.root?.name).toBe('Photos')
    expect(state.files).toHaveLength(2)
    expect(state.issues).toHaveLength(3)
    expect(state.history).toEqual([
      expect.objectContaining({
        status: 'completed',
        filesScanned: 2,
        bytesScanned: 150,
        duplicateGroups: null,
        recoverableBytes: null,
      }),
    ])
  })

  it('completes with no files for an empty folder', async () => {
    const manager = new ScanManager(async () => rootOf([]))
    await manager.selectAndScan()
    expect(manager.getState().progress).toMatchObject({ status: 'completed', filesDiscovered: 0 })
  })

  it('restores the previous results when the picker is dismissed', async () => {
    const pick = vi.fn().mockResolvedValueOnce(rootOf([fileEvent('a.txt')])).mockResolvedValue(null)
    const manager = new ScanManager(pick)
    await manager.selectAndScan()
    const before = manager.getState()

    const request = manager.selectAndScan()
    expect(manager.getState().progress.status).toBe('requesting-permission')
    await request
    expect(manager.getState()).toBe(before)
  })

  it('reports a refused folder request', async () => {
    const manager = new ScanManager(() => Promise.reject(new ScanError('Access was blocked.')))
    await manager.selectAndScan()
    expect(manager.getState()).toMatchObject({
      progress: { status: 'failed' },
      failureMessage: 'Access was blocked.',
      history: [],
    })
  })

  it('keeps earlier results when permission for a rescan is denied', async () => {
    const root = rootOf([fileEvent('a.txt')], { ensureAccess: async () => false })
    const manager = new ScanManager(async () => root)
    await manager.selectAndScan()
    await manager.rescan()
    const state = manager.getState()
    expect(state.failureMessage).toMatch(/no longer has permission/)
    expect(state.progress.status).toBe('completed')
    expect(state.files).toHaveLength(1)
  })

  it('replaces results on a rescan and gives each session its own ID', async () => {
    const manager = new ScanManager(async () => rootOf([fileEvent('a.txt')]))
    await manager.selectAndScan()
    const firstId = manager.getState().progress.scanId
    await manager.rescan()
    expect(manager.getState().files).toHaveLength(1)
    expect(manager.getState().progress.scanId).not.toBe(firstId)
    expect(manager.getState().history).toHaveLength(2)
  })

  it('publishes on a timer instead of once per file', async () => {
    const { root, send } = controlledRoot()
    const manager = new ScanManager(async () => root)
    const done = manager.selectAndScan()
    await vi.advanceTimersByTimeAsync(0)

    const listener = vi.fn()
    manager.subscribe(listener)
    for (let index = 0; index < 50; index += 1) await send(fileEvent(`${index}.txt`))
    expect(listener).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(PUBLISH_INTERVAL_MS)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(manager.getState().progress).toMatchObject({
      status: 'scanning',
      filesDiscovered: 50,
      currentPath: '49.txt',
      elapsedMs: PUBLISH_INTERVAL_MS,
    })
    expect(manager.getState().files).toEqual([])

    await send(null)
    await done
    expect(manager.getState().files).toHaveLength(50)
  })

  it('cancels at once, keeps partial results and ignores late events', async () => {
    const { root, send, isAborted } = controlledRoot()
    const manager = new ScanManager(async () => root)
    const done = manager.selectAndScan()
    await vi.advanceTimersByTimeAsync(0)
    await send(fileEvent('a.txt'))

    manager.cancel()
    expect(isAborted()).toBe(true)
    expect(manager.getState().progress).toMatchObject({ status: 'cancelled', filesDiscovered: 1 })

    await send(fileEvent('late.txt'))
    await done
    expect(manager.getState().files).toHaveLength(1)
    expect(manager.getState().history).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('lets a new scan start while a cancelled one is still unwinding', async () => {
    const slow = controlledRoot()
    const pick = vi
      .fn()
      .mockResolvedValueOnce(slow.root)
      .mockResolvedValueOnce(rootOf([fileEvent('new.txt')]))
    const manager = new ScanManager(pick)
    const first = manager.selectAndScan()
    await vi.advanceTimersByTimeAsync(0)
    manager.cancel()
    await manager.selectAndScan()
    await slow.send(fileEvent('old.txt'))
    await first
    expect(manager.getState().progress.status).toBe('completed')
    expect(manager.getState().files.map((node) => node.relativePath)).toEqual(['new.txt'])
  })

  it('ignores a second start while a scan is running', async () => {
    const { root, send } = controlledRoot()
    const pick = vi.fn().mockResolvedValue(root)
    const manager = new ScanManager(pick)
    const done = manager.selectAndScan()
    await vi.advanceTimersByTimeAsync(0)
    await manager.selectAndScan()
    await manager.rescan()
    expect(pick).toHaveBeenCalledTimes(1)
    await send(null)
    await done
  })

  it('fails with the reason and keeps files found before access was lost', async () => {
    const manager = new ScanManager(async () =>
      rootOf([], {
        scan: async function* () {
          yield fileEvent('a.txt')
          throw new ScanError('Permission was withdrawn.')
        },
      }),
    )
    await manager.selectAndScan()
    expect(manager.getState()).toMatchObject({
      progress: { status: 'failed', filesDiscovered: 1 },
      failureMessage: 'Permission was withdrawn.',
    })
  })

  it('caps stored issue details but not the count', async () => {
    const total = MAX_ISSUE_DETAILS + 5
    const events = Array.from({ length: total }, (_, index) => issueEvent(`${index}`))
    const manager = new ScanManager(async () => rootOf(events))
    await manager.selectAndScan()
    expect(manager.getState().issues).toHaveLength(MAX_ISSUE_DETAILS)
    expect(manager.getState().progress.errorCount).toBe(total)
  })

  it('adds hashes without changing the scan metadata', async () => {
    const manager = new ScanManager(async () =>
      rootOf(
        ['a', 'b', 'c'].map((id): ScanEvent => {
          const event = fileEvent(`${id}.txt`)
          return event.type === 'file' ? { ...event, file: { ...event.file, id } } : event
        }),
      ),
    )
    await manager.selectAndScan()
    const scanId = manager.getState().progress.scanId ?? ''
    const hashes = { md5: 'm', sha256: 's' }

    manager.recordHashes('another scan', new Map([['a', { status: 'cancelled' }]]))
    expect(manager.getState().files[0]?.hashStatus).toBeUndefined()

    manager.recordHashes(
      scanId,
      new Map([
        ['a', { status: 'hashed', hashes }],
        ['b', { status: 'failed', reason: 'changed' }],
      ]),
    )
    expect(manager.getState().files).toEqual([
      expect.objectContaining({ relativePath: 'a.txt', sizeBytes: 100, hashStatus: 'hashed', hashes }),
      expect.objectContaining({ relativePath: 'b.txt', hashStatus: 'failed', hashFailure: 'changed' }),
      expect.not.objectContaining({ hashStatus: expect.anything() }),
    ])

    // Cancelling a repeat run must not throw away hashes that are still valid.
    manager.recordHashes(scanId, new Map([['a', { status: 'cancelled' }]]))
    expect(manager.getState().files[0]?.hashes).toEqual(hashes)
  })

  it('adds duplicate totals to the scan and clears them when hashes change', async () => {
    const manager = new ScanManager(async () => rootOf([fileEvent('a.txt')]))
    await manager.selectAndScan()
    const scanId = manager.getState().progress.scanId ?? ''
    const { files } = manager.getState()

    manager.recordDuplicates('another scan', { groupCount: 9, recoverableBytes: 9 })
    expect(manager.getState().history[0]?.duplicateGroups).toBeNull()
    manager.recordDuplicates(scanId, { groupCount: 3, recoverableBytes: 500 })
    expect(manager.getState().history[0]).toMatchObject({
      duplicateGroups: 3,
      recoverableBytes: 500,
    })
    expect(manager.getState().files).toBe(files)

    manager.recordHashes(scanId, new Map())
    expect(manager.getState().history[0]).toMatchObject({
      duplicateGroups: null,
      recoverableBytes: null,
    })
  })
})
