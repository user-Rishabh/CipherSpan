import { CheckCheck, ListChecks } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tip'
import { addReviewTotals, type BulkResult } from '@/core/staging/smart-review'
import type { ReviewPlan } from '@/hooks/use-review-plans'
import { formatCount } from '@/lib/format'

const groupsOf = (count: number) => `${formatCount(count)} ${count === 1 ? 'group' : 'groups'}`
const filesOf = (count: number) => `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`

/** Runs an action on every plan and adds up what it did. */
function runOnAll(
  plans: readonly ReviewPlan[],
  action: (plan: ReviewPlan) => BulkResult,
): BulkResult {
  return plans.map(action).reduce(
    (sum, result) => ({
      groups: sum.groups + result.groups,
      files: sum.files + result.files,
      conflicts: sum.conflicts + result.conflicts,
    }),
    { groups: 0, files: 0, conflicts: 0 },
  )
}

interface BulkActionsProps {
  plans: readonly ReviewPlan[]
  onReviewIndividually: () => void
}

export function BulkActions({ plans, onReviewIndividually }: BulkActionsProps) {
  const [message, setMessage] = useState<string | null>(null)
  // Files of an earlier visit can't be opened or checked any more.
  const current = plans.filter(({ isCurrent }) => isCurrent)
  const { acceptableGroups, reviewGroups, filesSelected } = addReviewTotals(
    plans.map(({ totals }) => totals),
  )

  function acceptAll() {
    const { groups } = runOnAll(current, ({ staging, context }) =>
      staging.acceptAllRecommendations(context),
    )
    setMessage(
      groups === 0
        ? 'There are no more confident suggestions to accept.'
        : `The best copy is chosen in ${groupsOf(groups)}. Next, select the duplicates.`,
    )
  }

  function selectAll() {
    const { groups, files, conflicts } = runOnAll(current, ({ staging, context }) =>
      staging.stageAllEligible(context),
    )
    const parts = [
      files === 0
        ? 'No more duplicates can be selected at once.'
        : `${filesOf(files)} in ${groupsOf(groups)} added to your removal list. Nothing has been deleted.`,
      conflicts > 0 &&
        `${groupsOf(conflicts)} left out, because another review already uses the same files.`,
    ]
    setMessage(parts.filter(Boolean).join(' '))
  }

  function clear() {
    for (const { staging } of plans) staging.unstageAll()
    setMessage('Nothing is selected now. The copies you chose to keep are remembered.')
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={acceptableGroups > 0 ? 'default' : 'outline'}
          disabled={current.length === 0 || acceptableGroups === 0}
          onClick={acceptAll}
        >
          <CheckCheck aria-hidden />
          Accept All Recommendations
        </Button>
        <Button
          variant={acceptableGroups > 0 || filesSelected > 0 ? 'outline' : 'default'}
          disabled={current.length === 0}
          onClick={selectAll}
        >
          <ListChecks aria-hidden />
          Select All Eligible Duplicates
        </Button>
        <Button variant="outline" disabled={filesSelected === 0} onClick={clear}>
          Clear Selection
        </Button>
        <Button variant="outline" disabled={reviewGroups === 0} onClick={onReviewIndividually}>
          Review Individually
        </Button>
        <Tip label="What these buttons do">
          <span className="block">
            “Accept All Recommendations” chooses the copy to keep where the suggestion is clear.
            Your own choices stay as they are.
          </span>
          <span className="mt-2 block">
            “Select All Eligible Duplicates” puts the other copies on your removal list. It never
            selects the copy you keep, files of other people, or files CipherSpan isn't sure about.
          </span>
        </Tip>
      </div>
      <p role="status" className="mt-3 text-sm empty:hidden">
        {message}
      </p>
    </div>
  )
}
