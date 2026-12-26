import type { ReactNode } from 'react'

import { createPathMatcher } from '@/lib/file-list'
import { getFileKind, type FileKind } from '@/lib/file-kind'

export type MatchType = 'exact' | 'similar' | 'possible'

/** A line of the list of everything that was found. It is only there to look at. */
export interface FoundRow {
  key: string
  type: MatchType
  files: readonly { name: string; relativePath: string }[]
  render: (expanded: boolean, onToggle: () => void) => ReactNode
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
