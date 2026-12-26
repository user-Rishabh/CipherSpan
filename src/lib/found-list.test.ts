import { describe, expect, it } from 'vitest'

import { getFileKind } from '@/lib/file-kind'
import { filterFound, mergeFound, type FoundFilter, type FoundRow } from '@/lib/found-list'
import { groupByMain } from '@/lib/similar-list'

const row = (key: string, type: FoundRow['type'], ...names: string[]): FoundRow => ({
  key,
  source: 'local',
  type,
  files: names.map((name) => ({ name, relativePath: `a/${name}` })),
  render: () => null,
})
const rows = [
  row('doc', 'exact', 'cv.pdf', 'cv (1).pdf'),
  row('pic', 'exact', 'sea.jpg', 'sea copy.jpg'),
  row('alike', 'similar', 'sea.jpg', 'sea small.jpg'),
  row('maybe', 'possible', 'fox.png', 'dog.png'),
]
const list = (filter: Partial<FoundFilter>) =>
  filterFound(rows, { query: '', match: 'all', kind: 'all', ...filter }).map(({ key }) => key)

describe('mergeFound', () => {
  it('adds the findings of Google Drive without replacing any of this computer', () => {
    const drive: FoundRow = { ...row('drive:g1', 'exact', 'cv.pdf'), source: 'google-drive' }
    const merged = mergeFound([rows[0] as FoundRow, drive], rows.slice(2))
    expect(merged.map(({ key, source, type }) => [key, source, type])).toEqual([
      ['doc', 'local', 'exact'],
      ['drive:g1', 'google-drive', 'exact'],
      ['alike', 'local', 'similar'],
      ['maybe', 'local', 'possible'],
    ])
  })

  it('lists a finding once, however often it is reported', () => {
    expect(mergeFound(rows, rows)).toEqual(rows)
  })
})

describe('filterFound', () => {
  it('shows every kind of match in one list', () => {
    expect(list({})).toEqual(['doc', 'pic', 'alike', 'maybe'])
  })

  it('filters by kind of match', () => {
    expect(list({ match: 'exact' })).toEqual(['doc', 'pic'])
    expect(list({ match: 'similar' })).toEqual(['alike'])
    expect(list({ match: 'possible' })).toEqual(['maybe'])
  })

  it('filters by file type and by name', () => {
    expect(list({ kind: 'picture' })).toEqual(['pic', 'alike', 'maybe'])
    expect(list({ kind: 'document' })).toEqual(['doc'])
    expect(list({ kind: 'other' })).toEqual([])
    expect(list({ query: 'sea' })).toEqual(['pic', 'alike'])
  })
})

describe('getFileKind', () => {
  it.each([
    ['a.JPG', 'picture'],
    ['b.docx', 'document'],
    ['c.mp4', 'other'],
    ['README', 'other'],
  ])('%s is %s', (name, kind) => expect(getFileKind(name)).toBe(kind))
})

describe('groupByMain', () => {
  it('puts pairs with the same main picture together', () => {
    type Pairs = Parameters<typeof groupByMain>[0]
    const pair = (main: string, other: string) => ({
      main: { sha256: main },
      item: { sha256: other },
      comparison: {},
    })
    const pairs = [pair('a', 'b'), pair('c', 'd'), pair('a', 'e')] as unknown as Pairs
    expect(groupByMain(pairs).map(({ main, matches }) => [main.sha256, matches.length])).toEqual([
      ['a', 2],
      ['c', 1],
    ])
  })
})
