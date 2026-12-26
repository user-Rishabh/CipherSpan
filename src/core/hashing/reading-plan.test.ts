import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import {
  isUnsettled,
  listDeferredFiles,
  selectFilesToRead,
  type ReadingNeeds,
} from '@/core/hashing/reading-plan'
import type { FileNode, HashStatus } from '@/types'

const file = (name: string, sizeBytes: number | null, hashStatus: HashStatus = 'pending') =>
  ({ id: name, name, relativePath: name, sizeBytes, hashStatus, hashes: null }) as FileNode
const select = (files: readonly FileNode[], needs?: ReadingNeeds) => [
  ...selectFilesToRead(files, needs),
]

describe('selectFilesToRead', () => {
  it('leaves out files whose size no other file has', () => {
    expect(select([file('a', 1), file('b', 2), file('c', 2), file('d', 3)])).toEqual(['b', 'c'])
  })

  it('does not count one file twice', () => {
    expect(select([file('a', 1), file('a', 1)])).toEqual([])
  })

  it('reads files that something in another place could be a copy of', () => {
    expect(select([file('a', 1), file('b', 2)], { otherSizes: new Set([2, 9]) })).toEqual(['b'])
  })

  it('reads files that another check needs, and files without a known size', () => {
    const isNeededAnyway = ({ name }: FileNode) => name.endsWith('.jpg')
    expect(select([file('a.jpg', 1), file('b', 2), file('c', null)], { isNeededAnyway })).toEqual([
      'a.jpg',
      'c',
    ])
  })

  it('reads empty files, which all have the same size', () => {
    expect(select([file('a', 0), file('b', 0)])).toEqual(['a', 'b'])
  })

  it('leads to exactly the groups that reading everything leads to', () => {
    let seed = 7
    const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below
    for (let round = 0; round < 200; round += 1) {
      const contents = Array.from({ length: 60 }, () =>
        String.fromCharCode(97 + random(3)).repeat(random(25)),
      )
      const all = contents.map((content, index): FileNode => {
        const digest = (name: string) => createHash(name).update(content).digest('hex')
        return {
          ...file(`f${index}`, content.length, 'hashed'),
          hashes: { md5: digest('md5'), sha256: digest('sha256') },
        }
      })
      const needed = selectFilesToRead(all)
      const some = all.map((item): FileNode =>
        needed.has(item.id) ? item : { ...item, hashStatus: 'unique-size', hashes: null },
      )
      const groups = (files: readonly FileNode[]) =>
        detectDuplicates('s1', files, '2026-01-01T00:00:00.000Z').groups
      expect(groups(some)).toEqual(groups(all))
    }
  })
})

describe('listDeferredFiles', () => {
  it('has what was left out or stopped, but not what was read or could not be', () => {
    const files = [
      file('left out', 1, 'unique-size'),
      file('stopped', 1, 'cancelled'),
      file('read', 1, 'hashed'),
      file('broken', 1, 'failed'),
      file('other size', 2, 'unique-size'),
    ]
    expect(listDeferredFiles(files, new Set([1])).map(({ name }) => name)).toEqual([
      'left out',
      'stopped',
    ])
  })
})

it('tells left out files from ones that still have to be read', () => {
  const states: readonly HashStatus[] = ['pending', 'cancelled', 'failed', 'hashed', 'unique-size']
  expect(states.filter((hashStatus) => isUnsettled({ hashStatus }))).toEqual([
    'pending',
    'cancelled',
    'failed',
  ])
})
