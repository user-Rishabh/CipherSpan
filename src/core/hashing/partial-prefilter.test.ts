import { describe, expect, it } from 'vitest'

import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import { createHashers, DEFAULT_CHUNK_SIZE, hashBlob } from '@/core/hashing/hash-utils'
import { prefilterByHeadTail } from '@/core/hashing/partial-prefilter'
import type { FileNode } from '@/types'

function makeNode(id: string, bytes: Uint8Array): { node: FileNode; file: File } {
  const file = new File([new Uint8Array(bytes)], `${id}.bin`, { lastModified: 1700000000000 })
  const node: FileNode = {
    id,
    scanId: 's1',
    sourceId: 'local',
    name: `${id}.bin`,
    relativePath: `${id}.bin`,
    extension: 'bin',
    sizeBytes: bytes.byteLength,
    mimeType: null,
    createdAt: null,
    modifiedAt: new Date(1700000000000).toISOString(),
    hashStatus: 'pending',
    hashes: null,
    hashFailure: null,
    origin: { kind: 'local', handle: {} as FileSystemFileHandle },
  }
  return { node, file }
}

function makeOpener(entries: readonly { node: FileNode; file: File }[]) {
  const byId = new Map(entries.map(({ node, file }) => [node.id, file]))
  return async ({ id }: FileNode): Promise<File> => {
    const file = byId.get(id)
    if (!file) throw new Error(`Missing test file: ${id}`)
    return file
  }
}

describe('prefilterByHeadTail (Stage 2)', () => {
  const SIZE = 128 * 1024

  it('keeps identical files as candidates and confirms them via full SHA-256', async () => {
    const payload = new Uint8Array(SIZE).fill(0x41)
    const a = makeNode('a', payload)
    const b = makeNode('b', payload)
    const openFile = makeOpener([a, b])

    const result = await prefilterByHeadTail([a.node, b.node], { openFile })

    expect(result.eliminatedIds.size).toBe(0)
    expect(result.candidates.map((f) => f.id)).toEqual(['a', 'b'])

    const hashers = await createHashers()
    const hashed = []
    for (const node of result.candidates) {
      hashed.push({
        ...node,
        hashStatus: 'hashed' as const,
        hashes: await hashBlob(await openFile(node), hashers, DEFAULT_CHUNK_SIZE),
      })
    }
    const detection = detectDuplicates('s1', hashed, '2026-01-01T00:00:00.000Z')
    expect(detection.groups).toHaveLength(1)
    expect(detection.groups[0]?.fileCount).toBe(2)
  })

  it('eliminates different files with the same size when head or tail differs', async () => {
    const bufA = new Uint8Array(SIZE).fill(0x11)
    const bufB = new Uint8Array(SIZE).fill(0x11)
    bufB[SIZE - 1] = 0x22
    const a = makeNode('a', bufA)
    const b = makeNode('b', bufB)

    const result = await prefilterByHeadTail([a.node, b.node], {
      openFile: makeOpener([a, b]),
    })

    expect(result.candidates).toEqual([])
    expect(result.eliminatedIds).toEqual(new Set(['a', 'b']))
  })

  it('passes files differing only in their middle sections to full SHA-256, which rejects them', async () => {
    const bufA = new Uint8Array(SIZE).fill(0x33)
    const bufB = new Uint8Array(SIZE).fill(0x33)
    bufB[SIZE / 2] = 0x99
    const a = makeNode('a', bufA)
    const b = makeNode('b', bufB)
    const openFile = makeOpener([a, b])

    const result = await prefilterByHeadTail([a.node, b.node], { openFile })

    expect(result.eliminatedIds.size).toBe(0)
    expect(result.candidates.map((f) => f.id)).toEqual(['a', 'b'])

    const hashers = await createHashers()
    const hashed = []
    for (const node of result.candidates) {
      hashed.push({
        ...node,
        hashStatus: 'hashed' as const,
        hashes: await hashBlob(await openFile(node), hashers, DEFAULT_CHUNK_SIZE),
      })
    }
    const detection = detectDuplicates('s1', hashed, '2026-01-01T00:00:00.000Z')
    expect(detection.groups).toHaveLength(0)
  })

  it('bypasses pre-filtering for sizes matching Google Drive so full checksums remain available', async () => {
    const bufA = new Uint8Array(SIZE).fill(0x55)
    const bufB = new Uint8Array(SIZE).fill(0x66)
    const a = makeNode('a', bufA)
    const b = makeNode('b', bufB)

    const result = await prefilterByHeadTail([a.node, b.node], {
      openFile: makeOpener([a, b]),
      otherSizes: new Set([SIZE]),
    })

    expect(result.eliminatedIds.size).toBe(0)
    expect(result.candidates.map((f) => f.id)).toEqual(['a', 'b'])
  })

  it('records unreadable files as failures instead of eliminating them', async () => {
    const payload = new Uint8Array(SIZE).fill(0x77)
    const a = makeNode('a', payload)
    const b = makeNode('b', payload)

    const result = await prefilterByHeadTail([a.node, b.node], {
      openFile: async ({ id }) => {
        if (id === 'a') throw new DOMException('Denied', 'NotAllowedError')
        return b.file
      },
    })

    expect(result.failures.get('a')).toEqual({ status: 'failed', reason: 'permission-denied' })
    expect(result.eliminatedIds.has('a')).toBe(false)
  })
})
