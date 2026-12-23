import { describe, expect, it } from 'vitest'

import { filterFiles, getLocation, sortFiles } from '@/lib/file-list'
import type { FileNode } from '@/types'

function node(relativePath: string, sizeBytes: number | null = 0): FileNode {
  const name = relativePath.split('/').at(-1) ?? ''
  return { name, relativePath, sizeBytes, extension: null, modifiedAt: null } as FileNode
}

const names = (files: readonly FileNode[]) => files.map((file) => file.name)

describe('file list', () => {
  it('derives the location', () => {
    expect(getLocation(node('docs/old/a.txt'))).toBe('docs/old')
    expect(getLocation(node('a.txt'))).toBe('')
  })

  it('matches all words anywhere in the path, ignoring case', () => {
    const files = [node('2024/Tax.pdf'), node('2023/tax.pdf')]
    expect(filterFiles(files, ' tax 2024 ')).toEqual([files[0]])
    expect(filterFiles(files, '  ')).toBe(files)
  })

  it('sorts names naturally and does not change the input', () => {
    const files = [node('img10.png'), node('img2.png')]
    expect(names(sortFiles(files, { key: 'name', direction: 'ascending' }))).toEqual([
      'img2.png',
      'img10.png',
    ])
    expect(names(files)).toEqual(['img10.png', 'img2.png'])
  })

  it('sorts by size with unknown sizes smallest', () => {
    const files = [node('a', 1), node('b', null), node('c', 9)]
    expect(names(sortFiles(files, { key: 'size', direction: 'descending' }))).toEqual(['c', 'a', 'b'])
  })
})
