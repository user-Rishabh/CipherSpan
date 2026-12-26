import { Link } from 'react-router'

import { BulkActions } from '@/components/review/bulk-actions'
import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { addReviewTotals } from '@/core/staging/smart-review'
import type { ReviewPlan } from '@/hooks/use-review-plans'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { getPlanName } from '@/lib/staging-list'

interface ReviewSummaryProps {
  plans: readonly ReviewPlan[]
  onReviewIndividually: () => void
}

/** Where the user stands, and what can be done for many files at once. */
export function ReviewSummary({ plans, onReviewIndividually }: ReviewSummaryProps) {
  const totals = addReviewTotals(plans.map((plan) => plan.totals))
  const { selectedBytes, recoverableBytes, filesSelected } = totals
  const percent =
    recoverableBytes > 0 ? Math.min(100, Math.floor((selectedBytes / recoverableBytes) * 100)) : 0
  const names = plans.map(({ source, session }) => getPlanName(source, session)).join(' and ')
  const withSelection = plans.filter((plan) => plan.totals.filesSelected > 0)

  return (
    <Card>
      <div className="p-5 sm:p-6">
        <h2 className="font-semibold break-words">Duplicates in {names}</h2>
        <div className="mt-5">
          <StatList
            stats={[
              { label: 'Duplicate groups', value: formatCount(totals.groups) },
              { label: 'Duplicate copies', value: formatCount(totals.copies) },
              { label: 'Space you could free up', value: formatBytes(recoverableBytes) },
              { label: 'Confident suggestions', value: formatCount(totals.confidentGroups) },
              { label: 'Need your review', value: formatCount(totals.reviewGroups) },
            ]}
          />
        </div>
        <div className="mt-6">
          <BulkActions plans={plans} onReviewIndividually={onReviewIndividually} />
        </div>
      </div>
      <div className="rounded-b-lg border-t bg-muted/60 p-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-sm">
              <span className="font-semibold tabular-nums">
                {formatCount(filesSelected)} {filesSelected === 1 ? 'file' : 'files'} selected
              </span>
              <span className="text-muted-foreground tabular-nums">
                , {formatBytes(selectedBytes)} of {formatBytes(recoverableBytes)}
              </span>
            </p>
            <Progress
              value={percent}
              aria-label="Share of the possible space that is selected"
              className="mt-2 max-w-md"
            />
            <p className="mt-2 text-sm text-muted-foreground">
              Selected files stay where they are until you confirm the removal on the next page.
            </p>
          </div>
          {withSelection.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {withSelection.map(({ source }) => (
                <Button key={source} asChild>
                  <Link to={source === 'local' ? ROUTES.cleanup : ROUTES.driveCleanup}>
                    Continue to Remove Duplicates
                    {withSelection.length > 1 &&
                      (source === 'local' ? ' (My Computer)' : ' (Google Drive)')}
                  </Link>
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}
