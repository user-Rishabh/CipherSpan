import { collator, createPathMatcher } from '@/lib/file-list'
import type { DuplicateGroup } from '@/types'

export type GroupSort = 'recoverable' | 'largest' | 'smallest' | 'name-ascending' | 'name-descending'

const byName = (a: DuplicateGroup, b: DuplicateGroup) =>
  collator.compare(a.files[0].name, b.files[0].name)

const COMPARATORS: Record<GroupSort, (a: DuplicateGroup, b: DuplicateGroup) => number> = {
  recoverable: (a, b) => b.recoverableBytes - a.recoverableBytes || byName(a, b),
  largest: (a, b) => b.sizeBytes - a.sizeBytes || byName(a, b),
  smallest: (a, b) => a.sizeBytes - b.sizeBytes || byName(a, b),
  'name-ascending': byName,
  'name-descending': (a, b) => byName(b, a),
}

export function sortGroups(
  groups: readonly DuplicateGroup[],
  sort: GroupSort,
): readonly DuplicateGroup[] {
  return groups.toSorted(COMPARATORS[sort])
}

/**
 * Keeps groups where any copy matches the query and one copy has at least
 * `minimumBytes`. Matching groups stay complete, so no copy is hidden.
 */
export function filterGroups(
  groups: readonly DuplicateGroup[],
  query: string,
  minimumBytes: number,
): readonly DuplicateGroup[] {
  const matches = createPathMatcher(query)
  return groups.filter(
    (group) => group.sizeBytes >= minimumBytes && (!matches || group.files.some(matches)),
  )
}
