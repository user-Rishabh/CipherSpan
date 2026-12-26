import { ArrowLeft, History, Inbox } from 'lucide-react'
import { Link } from 'react-router'

import { LocalRemoval } from '@/components/cleanup/local-removal'
import { DriveRemoval } from '@/components/drive-cleanup/drive-removal'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useCleanup } from '@/hooks/use-cleanup'
import { useDriveCleanup } from '@/hooks/use-drive-cleanup'
import { useReviewPlans, type ReviewPlan } from '@/hooks/use-review-plans'
import { formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

const LINK =
  'rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50'

/** Choices from an earlier visit. Files may have changed since, so nothing of them is offered. */
function OutdatedChoices({ plan: { source, totals } }: { plan: ReviewPlan }) {
  const isDrive = source === 'google-drive'
  return (
    <Card role="note" className="flex gap-3 p-5 text-sm leading-relaxed">
      <History className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <p>
        You selected {formatCount(totals.filesSelected)}{' '}
        {totals.filesSelected === 1 ? 'file' : 'files'}{' '}
        {source === 'local'
          ? 'on this computer'
          : isDrive
            ? 'in Google Drive'
            : 'that are in both places'}{' '}
        on an earlier visit. They may have changed since then, so{' '}
        <Link to={isDrive ? ROUTES.drive : ROUTES.scan} className={LINK}>
          scan again
        </Link>{' '}
        before you remove them.
      </p>
    </Card>
  )
}

/** Step two of two: the selected files of both places, each confirmed on its own. */
export function RemovePage() {
  const local = useCleanup()
  const drive = useDriveCleanup()
  const plans = Object.values(useReviewPlans()).filter((plan) => plan !== null)
  const outdated = plans.filter(({ isCurrent, totals }) => !isCurrent && totals.filesSelected > 0)

  const isEmpty = [local, drive].every(
    ({ state, plan }) =>
      state.status === 'idle' && (plan?.groups.length ?? 0) + (plan?.unavailableGroups ?? 0) === 0,
  )
  const isInterrupted = [local, drive].some(
    ({ state }) => state.pastReports[0]?.status === 'interrupted',
  )

  return (
    <>
      <Link
        to={ROUTES.smartReview}
        className={`${LINK} mb-4 inline-flex items-center gap-1.5 text-sm`}
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to Review Files
      </Link>
      <PageHeader
        title="Remove Duplicates"
        description="These are the extra copies you selected. Nothing is removed until you confirm."
      />
      <div className="mt-8 space-y-6">
        {isInterrupted && (
          <p role="alert" className="text-sm text-destructive">
            The last removal was cut off.{' '}
            <Link to={ROUTES.cleanupHistory} className={LINK}>
              Check its files in Activity
            </Link>
            .
          </p>
        )}
        {outdated.map((plan) => (
          <OutdatedChoices key={plan.source} plan={plan} />
        ))}
        <LocalRemoval />
        <DriveRemoval />
        {isEmpty && outdated.length === 0 && (
          <Card>
            <EmptyState
              icon={Inbox}
              title="Nothing selected"
              description="In Review Files, tick the files whose extra copies you want to remove."
              action={
                <Button asChild>
                  <Link to={ROUTES.smartReview}>Go to Review Files</Link>
                </Button>
              }
            />
          </Card>
        )}
      </div>
    </>
  )
}
