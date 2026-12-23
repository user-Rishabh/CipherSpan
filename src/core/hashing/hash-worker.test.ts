import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HashResponse } from '@/core/hashing/hash-types'
import { HashWorkerClient } from '@/core/hashing/hash-worker-client'
import { serveHashing, type WorkerScope } from '@/core/hashing/hash-worker-host'
import {
  createBrokenWorker,
  createHashingWorker,
  createSilentWorker,
  type FakeWorker,
} from '@/test/fake-worker'

const ABC_MD5 = '900150983cd24fb0d6963f7d28e17f72'

async function openSilent(): Promise<{ client: HashWorkerClient; worker: FakeWorker }> {
  const worker = createSilentWorker()
  const client = HashWorkerClient.open(() => worker)
  await client.whenReady()
  return { client, worker }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('worker communication', () => {
  it('hashes several files in turn on one worker', async () => {
    const client = HashWorkerClient.open(createHashingWorker)
    await client.whenReady()
    const onProgress = vi.fn()
    expect((await client.hash(new Blob(['abc']), 2, onProgress)).md5).toBe(ABC_MD5)
    expect(onProgress).toHaveBeenLastCalledWith(3)
    expect((await client.hash(new Blob([]), 2, onProgress)).md5).toBe(
      'd41d8cd98f00b204e9800998ecf8427e',
    )
  })

  it('reports a read failure and stays usable', async () => {
    const client = HashWorkerClient.open(createHashingWorker)
    await client.whenReady()
    const unreadable = new Blob(['abc'])
    vi.spyOn(unreadable, 'slice').mockImplementation(() => {
      throw new DOMException('', 'NotReadableError')
    })
    await expect(client.hash(unreadable, 2, vi.fn())).rejects.toMatchObject({
      reason: 'unreadable',
    })
    expect((await client.hash(new Blob(['abc']), 2, vi.fn())).md5).toBe(ABC_MD5)
  })

  it('reports an unexpected hash library error', async () => {
    const messages: HashResponse[] = []
    const scope: WorkerScope = { onmessage: null, postMessage: (m) => messages.push(m) }
    const faulty = {
      init: () => {
        throw new Error('wasm trap')
      },
    } as never
    await serveHashing(scope, async () => ({ md5: faulty, sha256: faulty }))
    const data = { type: 'hash', jobId: '1', blob: new Blob(['a']), chunkSize: 1 } as const
    scope.onmessage?.({ data } as never)
    await vi.waitFor(() =>
      expect(messages).toContainEqual({ type: 'failed', jobId: '1', reason: 'hash-error' }),
    )
  })

  it('reports a hash library that cannot load', async () => {
    const postMessage = vi.fn()
    await serveHashing({ onmessage: null, postMessage }, () => Promise.reject(new Error('no wasm')))
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'init-failed' }))
  })

  it('ignores messages that belong to another job', async () => {
    const { client, worker } = await openSilent()
    const wrong = { md5: 'wrong', sha256: 'wrong' }
    const right = { md5: 'right', sha256: 'right' }
    const result = client.hash(new Blob(['a']), 1, vi.fn())
    worker.emit({ type: 'done', jobId: 'other', hashes: wrong, bytesProcessed: 1 })
    worker.emit({ type: 'done', jobId: '1', hashes: right, bytesProcessed: 1 })
    expect(await result).toEqual(right)
  })
})

describe('worker failure', () => {
  it('rejects when the worker cannot start', async () => {
    await expect(HashWorkerClient.open(createBrokenWorker).whenReady()).rejects.toThrow()
  })

  it('rejects the current file when the worker crashes', async () => {
    const { client, worker } = await openSilent()
    const result = client.hash(new Blob(['a']), 1, vi.fn())
    worker.crash()
    await expect(result).rejects.toMatchObject({ reason: 'worker-failed' })
    expect(worker.terminated).toBe(true)
  })

  it('detects a worker that dies without an error, but not one that is only slow', async () => {
    vi.useFakeTimers()
    const { client, worker } = await openSilent()
    const settled = vi.fn()
    client.hash(new Blob(['a']), 1, vi.fn()).catch(settled)

    for (let second = 0; second < 120; second += 2) {
      await vi.advanceTimersByTimeAsync(2_000)
      worker.emit({ type: 'heartbeat' })
    }
    expect(settled).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(30_000)
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ reason: 'worker-failed' }))
    expect(vi.getTimerCount()).toBe(0)
  })
})
