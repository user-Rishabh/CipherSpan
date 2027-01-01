import { ListChecks } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { addReviewTotals } from '@/core/staging/smart-review'
import type { ReviewPlan } from '@/hooks/use-review-plans'
import { formatBytes, formatCount } from '@/lib/format'
import { formatAutoSelectSummary } from '@/lib/review-list'
import { ROUTES } from '@/lib/routes'

const filesOf = (count: number) => `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`

interface ReviewSummaryProps {
  plans: readonly ReviewPlan[]
  onShowOpen: () => void
}

/** What was found, and the one button that does most of the work. */
export function ReviewSummary({ plans, onShowOpen }: ReviewSummaryProps) {
  const [message, setMessage] = useState<string | null>(null)
  const { copies, groups, recoverableBytes, reviewGroups, filesSelected } = addReviewTotals(
    plans.map(({ totals }) => totals),
  )
  // Files of an earlier visit can't be opened or checked any more.
  const current = plans.filter(({ isCurrent }) => isCurrent)

  function autoSelect() {
    const results = current.map(({ staging, context }) =>
      staging.stageAllEligible(context, { includeTied: true }),
    )
    setMessage(formatAutoSelectSummary(results))
  }

  function clearSelection() {
    for (const { staging } of plans) staging.unstageAll()
    setMessage('Selection cleared. Retention choices preserved.')
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.015em]">
            {copies === 0
              ? 'Nothing left to remove'
              : `${formatCount(copies)} extra ${copies === 1 ? 'copy' : 'copies'} of ${filesOf(groups)}`}
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
            {copies === 0
              ? 'There are no more copies here that you can remove.'
              : `You can free up to ${formatBytes(recoverableBytes)}. One copy of each file always stays.`}
          </p>
        </div>
        {copies > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button size="lg" disabled={current.length === 0} onClick={autoSelect}>
              <ListChecks aria-hidden />
              Auto-Select Duplicates
            </Button>
            {filesSelected > 0 && (
              <Button size="lg" variant="outline" onClick={clearSelection}>
                Clear Selection
              </Button>
            )}
          </div>
        )}
      </div>
      <p role="status" className="mt-3 text-sm empty:hidden">
        {message}
      </p>
      {reviewGroups > 0 && (
        <p className="mt-4 border-t pt-4 text-sm">
          {reviewGroups === 1
            ? "For 1 file, CipherSpan isn't sure which copy is best."
            : `For ${filesOf(reviewGroups)}, CipherSpan isn't sure which copy is best.`}{' '}
          <button
            type="button"
            onClick={onShowOpen}
            className="cursor-pointer rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            Choose {reviewGroups === 1 ? 'It' : 'Them'} Yourself
          </button>
        </p>
      )}
    </Card>
  )
}

/** Stays in view while the user scrolls, so the next step is never far away. */
export function SelectionBar({ plans }: { plans: readonly ReviewPlan[] }) {
  const { filesSelected, selectedBytes } = addReviewTotals(plans.map(({ totals }) => totals))
  if (filesSelected === 0) return null
  return (
    <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-input bg-popover p-4 shadow-2xl shadow-black/60 sm:px-5">
      <p className="text-sm">
        <span className="font-semibold tabular-nums">{filesOf(filesSelected)} selected</span>
        <span className="text-muted-foreground tabular-nums">, {formatBytes(selectedBytes)}</span>
      </p>
      <div className="flex gap-3">
        <Button
          variant="ghost"
          onClick={() => {
            for (const { staging } of plans) staging.unstageAll()
          }}
        >
          Clear Selection
        </Button>
        <Button asChild>
          <Link to={ROUTES.cleanup}>Continue</Link>
        </Button>
      </div>
    </div>
  )
}
