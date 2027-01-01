import { calculateRecoverableBytes } from '@/core/deduplication/storage-calculator'
import {
  getConfidentCopy,
  needsReview,
  type BulkResult,
  type ReviewContext,
} from '@/core/staging/smart-review'
import type { PlanSource } from '@/core/staging/staging-types'
import { getStagingStatus } from '@/core/staging/staging-validator'
import { collator, createPathMatcher } from '@/lib/file-list'
import { formatCount } from '@/lib/format'
import type { StagingGroup, StagingSession, StagingStatus } from '@/types'

/** What a list needs to know about a plan. */
export interface ListedPlan {
  source: PlanSource
  session: Pick<StagingSession, 'groups' | 'decisions'>
  context: ReviewContext
}

export interface ReviewItem<T extends ListedPlan = ListedPlan> {
  /** Unique across plans, which can contain the same files. */
  key: string
  plan: T
  group: StagingGroup
}

export type ReviewFilter = StagingStatus | 'all' | 'needs-review' | 'suggested'

export function getItemKey(source: PlanSource, groupId: string): string {
  return `${source}:${groupId}`
}

/** Groups with only one file left are finished. */
function isOpen({ files }: StagingGroup, { removedIds }: ReviewContext): boolean {
  return files.filter(({ id }) => !removedIds.has(id)).length > 1
}

/** Most space first. Ignores decisions, so groups stay in place while the user works. */
export function listReviewItems<T extends ListedPlan>(
  plans: readonly T[],
): readonly ReviewItem<T>[] {
  const space = ({ group }: ReviewItem<T>) =>
    calculateRecoverableBytes(group.files.length, group.sizeBytes)
  return plans
    .flatMap((plan) =>
      plan.session.groups
        .filter((group) => isOpen(group, plan.context))
        .map((group) => ({ key: getItemKey(plan.source, group.id), plan, group })),
    )
    .sort(
      (a, b) =>
        space(b) - space(a) ||
        collator.compare(a.group.files[0]?.name ?? '', b.group.files[0]?.name ?? ''),
    )
}

/** `pinnedKeys` stay listed whatever their status, so an open group never disappears mid-review. */
export function filterReviewItems<T extends ListedPlan>(
  items: readonly ReviewItem<T>[],
  query: string,
  filter: ReviewFilter,
  pinnedKeys: ReadonlySet<string>,
): readonly ReviewItem<T>[] {
  const matches = createPathMatcher(query)
  return items.filter(({ key, plan: { session, context }, group }) => {
    if (matches && !group.files.some(matches)) return false
    if (filter === 'all' || pinnedKeys.has(key)) return true
    const decision = session.decisions[group.id]
    if (filter === 'needs-review') return needsReview(group, decision, context)
    if (filter === 'suggested') return getConfidentCopy(group, context) !== null
    return getStagingStatus(group, decision) === filter
  })
}

/** Concise status summary after auto-selecting verified duplicate copies. */
export function formatAutoSelectSummary(results: readonly BulkResult[]): string {
  const added = results.reduce((sum, { files }) => sum + files, 0)
  const groups = results.reduce((sum, { groups }) => sum + groups, 0)
  const conflicts = results.reduce((sum, { conflicts }) => sum + conflicts, 0)
  const countOf = (n: number, singular: string, plural: string) =>
    `${formatCount(n)} ${n === 1 ? singular : plural}`

  return [
    added === 0
      ? 'There is nothing more to select at once.'
      : `${countOf(added, 'duplicate file', 'duplicate files')} selected across ${countOf(groups, 'group', 'groups')}. ${countOf(groups, 'recommended copy', 'recommended copies')} preserved. Nothing has been deleted.`,
    conflicts > 0 &&
      `${countOf(conflicts, 'file', 'files')} left out, because another review already uses the same copies.`,
  ]
    .filter(Boolean)
    .join(' ')
}
