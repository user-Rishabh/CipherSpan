import { calculateRecoverableBytes } from '@/core/deduplication/storage-calculator'
import { getStagingStatus } from '@/core/staging/staging-validator'
import { collator, createPathMatcher } from '@/lib/file-list'
import type { PlanSource } from '@/core/staging/staging-types'
import { ROUTES } from '@/lib/routes'
import type { StagingGroup, StagingSession, StagingStatus } from '@/types'

/** How each kind of plan is called in the interface, and where it is reviewed. */
export const PLAN_LABELS: Record<PlanSource, string> = {
  local: 'My Computer',
  'google-drive': 'Google Drive',
  cross: 'Local & Drive',
}

export const PLAN_ROUTES: Record<PlanSource, string> = {
  local: ROUTES.staging,
  'google-drive': ROUTES.driveStaging,
  cross: ROUTES.crossStaging,
}

/** Plans for both places store only the name of the local folder. */
export function getPlanName(source: PlanSource, { rootName }: StagingSession): string {
  return source === 'cross' ? `${rootName} and Google Drive` : rootName
}

/** Most space first. Ignores decisions, so groups stay in place while the user works. */
export function sortStagingGroups(groups: readonly StagingGroup[]): readonly StagingGroup[] {
  const space = (group: StagingGroup) =>
    calculateRecoverableBytes(group.files.length, group.sizeBytes)
  return groups.toSorted(
    (a, b) =>
      space(b) - space(a) || collator.compare(a.files[0]?.name ?? '', b.files[0]?.name ?? ''),
  )
}

/** `pinnedIds` stay listed whatever their status, so an open group never disappears mid-review. */
export function filterStagingGroups(
  groups: readonly StagingGroup[],
  decisions: StagingSession['decisions'],
  query: string,
  status: StagingStatus | 'all',
  pinnedIds: ReadonlySet<string>,
): readonly StagingGroup[] {
  const matches = createPathMatcher(query)
  return groups.filter((group) => {
    if (matches && !group.files.some(matches)) return false
    if (status === 'all' || pinnedIds.has(group.id)) return true
    return getStagingStatus(group, decisions[group.id]) === status
  })
}
