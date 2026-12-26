import type { ReactNode } from 'react'

import { createPathMatcher } from '@/lib/file-list'
import { getFileKind, type FileKind } from '@/lib/file-kind'
import type { FileSourceKind } from '@/types'

export type MatchType = 'exact' | 'similar' | 'possible'

/** A line of the list of everything that was found. It is only there to look at. */
export interface FoundRow {
  /** The same for the same finding, and never shared by two kinds of match or two sources. */
  key: string
  source: FileSourceKind
  type: MatchType
  files: readonly { name: string; relativePath: string }[]
  render: (expanded: boolean, onToggle: () => void) => ReactNode
}

/** Puts the findings of all checks in one list. None replaces another, and none is listed twice. */
export function mergeFound(...lists: readonly (readonly FoundRow[])[]): readonly FoundRow[] {
  const rows = new Map<string, FoundRow>()
  for (const row of lists.flat()) if (!rows.has(row.key)) rows.set(row.key, row)
  return [...rows.values()]
}

export interface FoundFilter {
  query: string
  match: MatchType | 'all'
  kind: FileKind | 'all'
}

export function filterFound(
  rows: readonly FoundRow[],
  { query, match, kind }: FoundFilter,
): readonly FoundRow[] {
  const matches = createPathMatcher(query)
  return rows.filter(
    ({ type, files }) =>
      (match === 'all' || match === type) &&
      (kind === 'all' || files.some(({ name }) => getFileKind(name) === kind)) &&
      (!matches || files.some(matches)),
  )
}
