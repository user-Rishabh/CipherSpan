import { createHash } from 'node:crypto'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { HashManager, type HashManagerOptions } from '@/core/hashing/hash-manager'
import { MAX_CONSECUTIVE_CRASHES, NO_DATA_LIMIT_MS } from '@/core/hashing/hash-queue'
import { HashSessionError } from '@/core/hashing/hash-types'
import {
  createBrokenWorker,
  createHashingWorker,
  createSilentWorker,
  trackWorkers,
  type FakeWorker,
} from '@/test/fake-worker'
import type { FileNode, HashOutcome } from '@/types'

const MODIFIED = Date.UTC(2026, 0, 1)

function node(name: string, content: string, overrides: Partial<FileNode> = {}): FileNode {
  return {
    id: `s1:${name}`,
    name,
    relativePath: name,
    sizeBytes: content.length,
    modifiedAt: new Date(MODIFIED).toISOString(),
    hashStatus: 'pending',
    ...overrides,
  } as FileNode
}

function setup(
  contents: Record<string, string>,
  options: Partial<HashManagerOptions> & { worker?: (index: number) => FakeWorker } = {},
) {
  const { worker = createHashingWorker, ...overrides } = options
  const { workers, createWorker } = trackWorkers(worker)
  const files = Object.entries(contents).map(([name, content]) => node(name, content))
  let outcomes: ReadonlyMap<string, HashOutcome> = new Map()
  const openFile = vi.fn(
    async ({ name }: FileNode) =>
      new File([contents[name] ?? ''], name, { lastModified: MODIFIED }),
  )
  const onFinish = vi.fn((_: string, result: ReadonlyMap<string, HashOutcome>) => {
    outcomes = result
  })
  const manager = new HashManager({
    createWorker,
    openFile,
    onFinish,
    ensureAccess: async () => true,
    concurrency: 2,
    chunkSize: 4,
    ...overrides,
  })
  return {
    manager,
    files,
    workers,
    openFile,
    onFinish,
    outcome: (name: string) => outcomes.get(`s1:${name}`),
    progress: () => manager.getState().progress,
  }
}

function sha256(content: string): string {
  return createHash('sha256').update(content).digest('hex')
}

describe('HashManager', () => {
  it('hashes many files and maps every result to its own file', async () => {
    const contents = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [`${index}.txt`, `content ${index} `.repeat(index)]),
    )
    const { manager, files, workers, outcome, progress } = setup(contents)
    await manager.start('s1', files)

    for (const [name, content] of Object.entries(contents)) {
      expect(outcome(name)).toMatchObject({ hashes: { sha256: sha256(content) } })
    }
    expect(progress()).toMatchObject({
      scanId: 's1',
      status: 'completed',
      filesHashed: 40,
      filesFailed: 0,
      filesRemaining: 0,
      bytesProcessed: Object.values(contents).join('').length,
      fraction: 1,
      activeJobs: [],
    })
    expect(workers).toHaveLength(2)
    expect(workers.every((worker) => worker.terminated)).toBe(true)
  })

  it('completes when every file is empty', async () => {
    const { manager, files, outcome, progress } = setup({ a: '', b: '' })
    await manager.start('s1', files)
    expect(outcome('a')).toMatchObject({ hashes: { sha256: sha256('') } })
    expect(progress()).toMatchObject({ status: 'completed', bytesProcessed: 0, fraction: 1 })
  })

  it('hashes a file once per scan unless asked to repeat it', async () => {
    const { manager, workers } = setup({ a: 'x' })
    const hashed = node('a', 'x', { hashStatus: 'hashed' })
    await manager.start('s1', [hashed])
    expect(workers).toHaveLength(0)

    await manager.start('s1', [hashed, hashed], { includeHashed: true })
    expect(workers.flatMap((worker) => worker.requests)).toHaveLength(1)
  })

  it('allows one session at a time', async () => {
    const { manager, files, onFinish } = setup({ a: 'x' })
    await Promise.all([manager.start('s1', files), manager.start('s1', files)])
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('records unreadable, deleted and changed files, and continues', async () => {
    const { manager, files, outcome, progress, openFile } = setup({
      locked: 'x',
      gone: 'x',
      grown: 'x',
      touched: 'x',
      ok: 'x',
    })
    openFile.mockImplementation(async ({ name }) => {
      if (name === 'locked') throw new DOMException('', 'NotReadableError')
      if (name === 'gone') throw new DOMException('', 'NotFoundError')
      return new File([name === 'grown' ? 'xx' : 'x'], name, {
        lastModified: name === 'touched' ? MODIFIED + 1 : MODIFIED,
      })
    })
    await manager.start('s1', files)
    expect(outcome('locked')).toEqual({ status: 'failed', reason: 'unreadable' })
    expect(outcome('gone')).toEqual({ status: 'failed', reason: 'not-found' })
    expect(outcome('grown')).toEqual({ status: 'failed', reason: 'changed' })
    expect(outcome('touched')).toEqual({ status: 'failed', reason: 'changed' })
    expect(outcome('ok')).toMatchObject({ status: 'hashed' })
    expect(progress()).toMatchObject({ status: 'completed', filesHashed: 1, filesFailed: 4 })
    expect(manager.getState().failures).toHaveLength(4)
  })

  it('does not accept hashes of a file that changed while it was read', async () => {
    const { manager, files, outcome, openFile } = setup({ a: 'x' })
    openFile
      .mockResolvedValueOnce(new File(['x'], 'a', { lastModified: MODIFIED }))
      .mockResolvedValueOnce(new File(['x'], 'a', { lastModified: MODIFIED + 5 }))
    await manager.start('s1', files)
    expect(outcome('a')).toEqual({ status: 'failed', reason: 'changed' })
  })

  it('stops the session when folder permission is withdrawn', async () => {
    const { manager, files, openFile, outcome, workers } = setup(
      { a: 'x', b: 'x', c: 'x' },
      { concurrency: 1 },
    )
    openFile.mockImplementation(async ({ name }) => {
      if (name === 'b') throw new HashSessionError('Permission was withdrawn.')
      return new File(['x'], name, { lastModified: MODIFIED })
    })
    await manager.start('s1', files)
    expect(manager.getState()).toMatchObject({
      progress: { status: 'failed', filesHashed: 1, filesRemaining: 2 },
      failureMessage: 'Permission was withdrawn.',
    })
    expect(outcome('a')).toMatchObject({ status: 'hashed' })
    expect(outcome('b')).toBeUndefined()
    expect(workers.every((worker) => worker.terminated)).toBe(true)
  })

  it('does not start without permission', async () => {
    const { manager, files, workers, progress } = setup(
      { a: 'x' },
      { ensureAccess: async () => false },
    )
    await manager.start('s1', files)
    expect(progress().status).toBe('failed')
    expect(workers).toHaveLength(0)
  })

  it('replaces a crashed worker and fails only its file', async () => {
    const { manager, files, workers, outcome, progress } = setup(
      { a: 'x', b: 'x', c: 'x' },
      {
        concurrency: 1,
        worker: (index) => {
          if (index > 0) return createHashingWorker()
          const worker = createSilentWorker()
          worker.postMessage = () => queueMicrotask(worker.crash)
          return worker
        },
      },
    )
    await manager.start('s1', files)
    expect(outcome('a')).toEqual({ status: 'failed', reason: 'worker-failed' })
    expect(progress()).toMatchObject({ status: 'completed', filesHashed: 2, filesFailed: 1 })
    expect(workers).toHaveLength(2)
  })

  it('gives up after repeated crashes instead of restarting for ever', async () => {
    const contents = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`${i}`, 'x']))
    const { manager, files, workers, progress } = setup(contents, {
      concurrency: 1,
      worker: () => {
        const worker = createSilentWorker()
        worker.postMessage = () => queueMicrotask(worker.crash)
        return worker
      },
    })
    await manager.start('s1', files)
    expect(workers).toHaveLength(MAX_CONSECUTIVE_CRASHES)
    expect(progress()).toMatchObject({ status: 'failed', filesHashed: 0 })
  })

  it('fails when no worker can start, and carries on when only one cannot', async () => {
    const none = setup({ a: 'x' }, { worker: createBrokenWorker })
    await none.manager.start('s1', none.files)
    expect(none.progress()).toMatchObject({ status: 'failed', filesHashed: 0, filesRemaining: 1 })

    const one = setup(
      { a: 'x', b: 'x', c: 'x' },
      { worker: (index) => (index === 0 ? createBrokenWorker() : createHashingWorker()) },
    )
    await one.manager.start('s1', one.files)
    expect(one.progress()).toMatchObject({ status: 'completed', filesHashed: 3 })
  })

  it('cancels at once, terminates workers and never marks unfinished files as hashed', async () => {
    const { manager, files, workers, outcome, progress, onFinish } = setup(
      { a: 'x', b: 'x', c: 'x' },
      { concurrency: 2, worker: createSilentWorker },
    )
    const done = manager.start('s1', files)
    await vi.waitFor(() => expect(workers[1]?.requests).toHaveLength(1))

    const hashes = { md5: 'm', sha256: 's' }
    workers[0]?.emit({ type: 'done', jobId: '1', hashes, bytesProcessed: 1 })
    await vi.waitFor(() => expect(workers[0]?.requests).toHaveLength(2))

    manager.cancel()
    expect(progress()).toMatchObject({
      status: 'cancelled',
      filesHashed: 1,
      filesCancelled: 2,
      filesRemaining: 0,
    })
    expect(workers.every((worker) => worker.terminated)).toBe(true)
    await done
    expect(outcome('a')).toEqual({ status: 'hashed', hashes })
    expect(outcome('b')).toEqual({ status: 'cancelled' })
    expect(outcome('c')).toEqual({ status: 'cancelled' })
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('can start again after a cancel', async () => {
    const { manager, files, progress } = setup(
      { a: 'x' },
      { worker: (index) => (index === 0 ? createSilentWorker() : createHashingWorker()) },
    )
    const first = manager.start('s1', files)
    await vi.waitFor(() => expect(progress().activeJobs).toBeDefined())
    manager.cancel()
    await manager.start('s1', files)
    await first
    expect(progress()).toMatchObject({ status: 'completed', filesHashed: 1 })
  })

  describe('a file that delivers no data', () => {
    afterEach(() => vi.useRealTimers())
    const BEAT_MS = 2_000

    /** Workers that say they are alive, but answer only when the test says so. */
    function setupWaiting(contents: Record<string, string>) {
      const app = setup(contents, { concurrency: 1, worker: createSilentWorker })
      const beat = async (count: number) => {
        for (let index = 0; index < count; index += 1) {
          await vi.advanceTimersByTimeAsync(BEAT_MS)
          for (const worker of app.workers) worker.emit({ type: 'heartbeat' })
          await vi.advanceTimersByTimeAsync(0)
        }
      }
      return { ...app, beat }
    }
    const LIMIT = NO_DATA_LIMIT_MS / BEAT_MS

    it('is given up after three minutes and reported, and the others follow', async () => {
      vi.useFakeTimers()
      const names = ['a', 'b', 'c', 'd', 'e']
      const app = setupWaiting(Object.fromEntries(names.map((name) => [name, 'x'])))
      const done = app.manager.start('s1', app.files)
      await vi.advanceTimersByTimeAsync(0)
      await app.beat(LIMIT - 1)
      expect(app.progress().filesFailed).toBe(0)
      // More in a row than the number of crashes after which a check gives up.
      await app.beat(3 * LIMIT + 10)
      expect(app.workers.length).toBeGreaterThan(MAX_CONSECUTIVE_CRASHES)
      const hashes = { md5: 'm', sha256: 's' }
      app.workers.at(-1)?.emit({ type: 'done', jobId: '1', hashes, bytesProcessed: 1 })
      await done
      expect(app.progress()).toMatchObject({ status: 'completed', filesHashed: 1, filesFailed: 4 })
      expect(app.outcome('a')).toEqual({ status: 'failed', reason: 'stalled' })
      expect(app.manager.getState().failures[0]).toEqual({ path: 'a', reason: 'stalled' })
      expect(app.workers.every(({ terminated }) => terminated)).toBe(true)
    })

    it('is not given up as long as some data arrives', async () => {
      vi.useFakeTimers()
      const app = setupWaiting({ a: 'xxxx' })
      void app.manager.start('s1', app.files)
      await vi.advanceTimersByTimeAsync(0)
      for (let part = 1; part <= 3; part += 1) {
        await app.beat(LIMIT - 1)
        app.workers[0]?.emit({ type: 'progress', jobId: '1', bytesProcessed: part })
      }
      expect(app.progress()).toMatchObject({ status: 'hashing', filesFailed: 0 })
      app.manager.cancel()
    })

    it('can be stopped at once while it waits', async () => {
      vi.useFakeTimers()
      const app = setupWaiting({ a: 'x' })
      const done = app.manager.start('s1', app.files)
      await vi.advanceTimersByTimeAsync(0)
      await app.beat(10)
      app.manager.cancel()
      await done
      expect(app.progress()).toMatchObject({ status: 'cancelled', filesCancelled: 1 })
      expect(app.workers[0]?.terminated).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
    })

    it('can be stopped at once while it is being opened', async () => {
      const app = setup(
        { a: 'x' },
        { worker: createSilentWorker, openFile: () => new Promise(() => undefined) },
      )
      const done = app.manager.start('s1', app.files)
      await vi.waitFor(() => expect(app.progress().activeJobs).toBeDefined())
      app.manager.cancel()
      await done
      expect(app.progress()).toMatchObject({ status: 'cancelled', filesCancelled: 1 })
    })

    it('is given up as well if it cannot even be opened', async () => {
      vi.useFakeTimers()
      const app = setup(
        { a: 'x' },
        { worker: createSilentWorker, openFile: () => new Promise(() => undefined) },
      )
      const done = app.manager.start('s1', app.files)
      await vi.advanceTimersByTimeAsync(NO_DATA_LIMIT_MS + 1)
      await done
      expect(app.outcome('a')).toEqual({ status: 'failed', reason: 'stalled' })
    })
  })
})
