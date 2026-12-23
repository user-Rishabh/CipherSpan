import { describe, expect, it, vi } from 'vitest'

import { DuplicateDetector } from '@/core/deduplication/duplicate-detector'
import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import { calculateRecoverableBytes } from '@/core/deduplication/storage-calculator'
import { createHashers, hashBlob } from '@/core/hashing/hash-utils'
import { filterGroups, sortGroups } from '@/lib/duplicate-list'
import type { DuplicateGroup, FileNode } from '@/types'

// Published pair (Wang and Yu, 2005) with different content but the same size and MD5.
const COLLISION_A =
  'd131dd02c5e6eec4693d9a0698aff95c2fcab58712467eab4004583eb8fb7f89' +
  '55ad340609f4b30283e488832571415a085125e8f7cdc99fd91dbdf280373c5b' +
  'd8823e3156348f5bae6dacd436c919c6dd53e2b487da03fd02396306d248cda0' +
  'e99f33420f577ee8ce54b67080a80d1ec69821bcb6a8839396f9652b6ff72a70'
const COLLISION_B =
  'd131dd02c5e6eec4693d9a0698aff95c2fcab50712467eab4004583eb8fb7f89' +
  '55ad340609f4b30283e4888325f1415a085125e8f7cdc99fd91dbd7280373c5b' +
  'd8823e3156348f5bae6dacd436c919c6dd53e23487da03fd02396306d248cda0' +
  'e99f33420f577ee8ce54b67080280d1ec69821bcb6a8839396f965ab6ff72a70'

const DETECTED_AT = '2026-12-23T18:00:00.000Z'

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(hex.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16))
}

/** Builds a scanned file whose hashes come from the real hashing engine. */
async function hashed(relativePath: string, content: string | Uint8Array<ArrayBuffer>) {
  const blob = new Blob([content])
  return {
    ...unhashed(relativePath, blob.size),
    hashStatus: 'hashed',
    hashes: await hashBlob(blob, await createHashers(), 3),
  } satisfies FileNode
}

function unhashed(relativePath: string, sizeBytes: number | null): FileNode {
  return {
    id: `s1:${relativePath}`,
    scanId: 's1',
    sourceId: 'local',
    name: relativePath.split('/').at(-1) ?? '',
    relativePath,
    extension: null,
    sizeBytes,
    mimeType: null,
    createdAt: null,
    modifiedAt: null,
    hashStatus: 'pending',
    hashes: null,
    hashFailure: null,
    origin: { kind: 'local', handle: {} as FileSystemFileHandle },
  }
}

const detect = (files: readonly FileNode[]) => detectDuplicates('s1', files, DETECTED_AT)
const paths = (group: DuplicateGroup | undefined) => group?.files.map((file) => file.relativePath)

describe('detectDuplicates', () => {
  it('matches identical content across names, extensions, folders and dates', async () => {
    const files = [
      await hashed('report.pdf', 'same content'),
      { ...(await hashed('old/backup.bak', 'same content')), modifiedAt: '2001-01-01T00:00:00Z' },
    ]
    const { groups, totals } = detect(files)
    expect(groups).toEqual([
      {
        id: `s1:12:${files[0]?.hashes?.sha256}`,
        sha256: files[0]?.hashes?.sha256,
        sizeBytes: 12,
        files: [files[1], files[0]],
        fileCount: 2,
        totalBytes: 24,
        recoverableBytes: 12,
        verification: 'verified',
        detectedAt: DETECTED_AT,
        recommendation: null,
        selectedMasterId: null,
      },
    ])
    expect(totals).toEqual({
      filesAnalyzed: 2,
      filesExcluded: 0,
      groupCount: 1,
      duplicateFiles: 2,
      uniqueFiles: 0,
      recoverableBytes: 12,
    })
  })

  it('does not match on size or name alone', async () => {
    const { groups, totals } = detect([
      await hashed('a/photo.jpg', 'AAAA'),
      await hashed('b/photo.jpg', 'AAAB'),
    ])
    expect(groups).toEqual([])
    expect(totals).toMatchObject({ uniqueFiles: 2, groupCount: 0, recoverableBytes: 0 })
  })

  it('does not match files of different sizes, even if their hashes were equal', async () => {
    const file = await hashed('a', 'abc')
    expect(detect([file, await hashed('b', 'abcd')]).groups).toEqual([])
    expect(detect([file, { ...file, id: 's1:b', sizeBytes: 4 }]).groups).toEqual([])
  })

  it('is not fooled by files made to share an MD5 hash', async () => {
    const [first, second] = await Promise.all([
      hashed('a', fromHex(COLLISION_A)),
      hashed('b', fromHex(COLLISION_B)),
    ])
    expect(first.sizeBytes).toBe(second.sizeBytes)
    expect(first.hashes.md5).toBe(second.hashes.md5)
    expect(detect([first, second]).groups).toEqual([])
  })

  it('puts every copy of the same content in one group', async () => {
    const files = await Promise.all(['d', 'b', 'a', 'c'].map((name) => hashed(name, '12345')))
    const { groups } = detect(files)
    expect(groups).toHaveLength(1)
    expect(paths(groups[0])).toEqual(['a', 'b', 'c', 'd'])
    expect(groups[0]).toMatchObject({ fileCount: 4, totalBytes: 20, recoverableBytes: 15 })
  })

  it('groups empty files, which free no space', async () => {
    const { groups, totals } = detect([await hashed('a', ''), await hashed('b', '')])
    expect(groups[0]).toMatchObject({ sizeBytes: 0, fileCount: 2, recoverableBytes: 0 })
    expect(totals.recoverableBytes).toBe(0)
  })

  it('leaves out files without a complete, valid hash and size', async () => {
    const good = await hashed('good', 'data')
    const invalid: FileNode[] = [
      unhashed('pending', 4),
      { ...unhashed('failed', 4), hashStatus: 'failed', hashFailure: 'unreadable' },
      { ...unhashed('cancelled', 4), hashStatus: 'cancelled' },
      // Leftover hashes must not count when the status says hashing did not succeed.
      { ...good, id: 's1:stale-failed', hashStatus: 'failed' },
      { ...good, id: 's1:stale-cancelled', hashStatus: 'cancelled' },
      { ...good, id: 's1:partial', hashes: { md5: '', sha256: good.hashes.sha256.slice(0, 32) } },
      { ...good, id: 's1:no-size', sizeBytes: null },
      { ...good, id: 's1:nan', sizeBytes: Number.NaN },
      { ...good, id: 's1:negative', sizeBytes: -1 },
    ]
    const { groups, totals } = detect([good, ...invalid])
    expect(groups).toEqual([])
    expect(totals).toMatchObject({ filesAnalyzed: 1, filesExcluded: invalid.length })
  })

  it('separates independent groups and never repeats a file', async () => {
    const files = await Promise.all([
      hashed('a1', 'AAAA'),
      hashed('b1', 'BBBB'),
      hashed('a2', 'AAAA'),
      hashed('c1', 'CCCCCC'),
      hashed('b2', 'BBBB'),
      hashed('c2', 'CCCCCC'),
      hashed('c3', 'CCCCCC'),
      hashed('unique', 'DDDD'),
    ])
    const { groups, totals } = detect(files)
    expect(groups.map(paths)).toEqual([
      ['a1', 'a2'],
      ['b1', 'b2'],
      ['c1', 'c2', 'c3'],
    ])
    const ids = groups.flatMap((group) => group.files.map((file) => file.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(totals).toEqual({
      filesAnalyzed: 8,
      filesExcluded: 0,
      groupCount: 3,
      duplicateFiles: 7,
      uniqueFiles: 1,
      recoverableBytes: 4 + 4 + 2 * 6,
    })
  })

  it('does not match a file with itself when it is listed twice', async () => {
    const file = await hashed('a', 'x')
    expect(detect([file, file]).groups).toEqual([])
  })

  it('gives the same groups and IDs when repeated, without changing its input', async () => {
    const files = await Promise.all([hashed('a', 'x'), hashed('b', 'x'), hashed('c', 'y')])
    const before = structuredClone(files)
    const first = detect(files)
    expect(detect(files)).toEqual(first)
    expect(detect(files.toReversed()).groups).toEqual(first.groups)
    expect(files).toEqual(before)
  })

  it('flags a group whose MD5 hashes contradict each other and promises no space', async () => {
    const file = await hashed('a', 'x')
    const { groups, totals } = detect([
      file,
      { ...file, id: 's1:b', relativePath: 'b', hashes: { ...file.hashes, md5: 'other' } },
    ])
    expect(groups[0]).toMatchObject({ verification: 'inconsistent', recoverableBytes: 0 })
    expect(totals.recoverableBytes).toBe(0)
  })

  it('handles no files', () => {
    expect(detect([]).totals).toMatchObject({ filesAnalyzed: 0, uniqueFiles: 0 })
  })
})

describe('calculateRecoverableBytes', () => {
  it.each([
    [2, 100, 100],
    [5, 1_000, 4_000],
    [3, 6 * 1024 ** 3, 12 * 1024 ** 3],
    [4, 0, 0],
    [1, 100, 0],
    [0, 100, 0],
  ])('keeps one of %i files of %i bytes', (count, size, expected) => {
    expect(calculateRecoverableBytes(count, size)).toBe(expected)
  })
})

describe('DuplicateDetector', () => {
  it('reports its status and totals, and replaces the result when repeated', async () => {
    const files = await Promise.all([hashed('a', 'x'), hashed('b', 'x')])
    const onFinish = vi.fn()
    const detector = new DuplicateDetector(onFinish)

    const run = detector.detect('s1', files)
    expect(detector.getState().status).toBe('detecting')
    await Promise.all([run, detector.detect('s1', files)])
    expect(onFinish).toHaveBeenCalledTimes(1)

    await detector.detect('s1', files)
    const state = detector.getState()
    expect(state.status === 'completed' && state.result.groups).toHaveLength(1)
    expect(onFinish).toHaveBeenLastCalledWith('s1', expect.objectContaining({ groupCount: 1 }))
  })
})

describe('duplicate list', () => {
  async function createGroups() {
    return detect(
      await Promise.all([
        hashed('img10.png', 'ten bytes!'),
        hashed('copies/x.png', 'ten bytes!'),
        hashed('img2.png', 'abc'),
        hashed('p', 'abc'),
        hashed('q', 'abc'),
        hashed('r', 'abc'),
        hashed('s', 'abc'),
      ]),
    ).groups
  }
  const sizes = (groups: readonly DuplicateGroup[]) => groups.map((group) => group.sizeBytes)

  it('sorts by recoverable space, size and name', async () => {
    const groups = await createGroups()
    expect(sizes(sortGroups(groups, 'recoverable'))).toEqual([3, 10])
    expect(sizes(sortGroups(groups, 'largest'))).toEqual([10, 3])
    expect(sizes(sortGroups(groups, 'smallest'))).toEqual([3, 10])
    expect(sizes(sortGroups(groups, 'name-ascending'))).toEqual([3, 10])
    expect(sizes(sortGroups(groups, 'name-descending'))).toEqual([10, 3])
  })

  it('filters by any copy and by size, keeping groups complete', async () => {
    const groups = await createGroups()
    const [match, ...others] = filterGroups(groups, 'COPIES', 0)
    expect(others).toEqual([])
    expect(match?.files).toHaveLength(2)
    expect(sizes(filterGroups(groups, '', 10))).toEqual([10])
    expect(filterGroups(groups, 'nothing', 0)).toEqual([])
  })
})
