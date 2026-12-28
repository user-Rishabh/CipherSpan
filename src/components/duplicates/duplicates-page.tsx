import { CircleAlert, CircleCheck, Copy, LoaderCircle } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { useExactRows } from '@/components/duplicates/exact-rows'
import { FoundList } from '@/components/duplicates/found-list'
import { PageHeader } from '@/components/layout/page-header'
import { SavedPictureData, useCompareRows } from '@/components/similar/compare-rows'
import { UncheckedFiles } from '@/components/similar/unchecked-files'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { TechnicalDetails } from '@/components/ui/technical-details'
import { useCoverageGaps } from '@/hooks/use-coverage'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { useSimilarImages } from '@/hooks/use-similar-images'
import { describeGaps } from '@/lib/coverage-gaps'
import { formatBytes, formatCount } from '@/lib/format'
import { mergeFound } from '@/lib/found-list'
import { ROUTES } from '@/lib/routes'

function OpenDrive() {
  return (
    <Button asChild>
      <Link to={ROUTES.drive}>Open Google Drive</Link>
    </Button>
  )
}

/** Everything that the scans found, to look at. Choosing and removing comes after it. */
export function DuplicatesPage() {
  const { view } = useDuplicateDetection()
  const { detection, scan } = useDriveDuplicates()
  const { status: pictureStatus } = useSimilarImages()
  const gaps = useCoverageGaps()
  const { rows: exactRows, extraCopies, bytes } = useExactRows()
  const compareRows = useCompareRows()
  const { local, 'google-drive': drive } = useReviewPlans()
  const rows = useMemo(() => mergeFound(exactRows, compareRows), [exactRows, compareRows])

  const hasLocal = view.status === 'completed'
  const hasDrive = detection.status === 'completed'
  const isLocalBusy =
    view.status === 'detecting' ||
    (view.status === 'unavailable' && view.reason === 'busy') ||
    pictureStatus === 'running'
  const isBusy =
    isLocalBusy || detection.status === 'detecting' || scan.progress.status === 'scanning'
  const alike = compareRows.length

  return (
    <>
      <PageHeader
        title="Duplicates"
        description="Everything CipherSpan found in your files. Open a line to see where the files are."
      />
      <div className="mt-8 space-y-6">
        {isBusy && (
          <p role="status" className="flex flex-wrap items-center gap-2.5 text-sm">
            <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden />
            Still checking your files.
            <Link
              to={isLocalBusy ? ROUTES.scan : ROUTES.drive}
              className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
            >
              See Progress
            </Link>
          </p>
        )}

        {rows.length > 0 && (
          <>
            <Card className="flex flex-wrap items-center justify-between gap-5 p-6">
              <div>
                <p className="text-lg font-semibold">
                  {extraCopies > 0
                    ? `${formatCount(extraCopies)} duplicate ${extraCopies === 1 ? 'file' : 'files'} found`
                    : gaps.length > 0
                      ? 'No exact copies so far, but some pictures look alike'
                      : 'No exact copies, but some pictures look alike'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {extraCopies > 0
                    ? `You could free up to ${formatBytes(bytes)}. In Review Files, you choose what to remove.`
                    : 'They are not the same file, so CipherSpan only shows them.'}
                </p>
                {gaps.length > 0 && !isBusy && <p className="mt-2 text-sm">{describeGaps(gaps)}</p>}
              </div>
              {extraCopies > 0 && (
                <Button asChild>
                  <Link to={ROUTES.smartReview}>Review Files</Link>
                </Button>
              )}
            </Card>
            <FoundList rows={rows} />
          </>
        )}

        {rows.length === 0 && !isBusy && (
          <Card>
            {gaps.length > 0 && (hasLocal || hasDrive) ? (
              <EmptyState
                icon={CircleAlert}
                title="No duplicates among the files that could be compared"
                description={describeGaps(gaps)}
                action={gaps.some(({ isCompared }) => !isCompared) && <OpenDrive />}
              />
            ) : gaps.length > 0 ? (
              <EmptyState
                icon={CircleAlert}
                title="Your files haven't been compared yet"
                description={`${describeGaps(gaps)} Finish the check to see the duplicates here.`}
                action={
                  gaps.some(({ source }) => source === 'local') ? (
                    <Button asChild>
                      <Link to={ROUTES.scan}>Open My Computer</Link>
                    </Button>
                  ) : (
                    <OpenDrive />
                  )
                }
              />
            ) : hasLocal || hasDrive ? (
              <EmptyState
                icon={CircleCheck}
                title="No duplicate files left"
                description="CipherSpan found no other files that are the same."
              />
            ) : (
              <EmptyState
                icon={Copy}
                title="Nothing scanned yet"
                description={
                  local || drive
                    ? 'Scan again to see the duplicates here. Your choices from last time are still in Review Files.'
                    : 'Scan a folder or Google Drive first. The duplicates are then listed here.'
                }
                action={
                  <span className="flex flex-wrap justify-center gap-3">
                    <Button asChild>
                      <Link to={ROUTES.scan}>Open My Computer</Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link to={ROUTES.drive}>Open Google Drive</Link>
                    </Button>
                  </span>
                }
              />
            )}
          </Card>
        )}

        {(hasLocal || hasDrive) && <UncheckedFiles isComplete={gaps.length === 0} />}
        {hasLocal && hasDrive && (
          <p className="text-sm text-muted-foreground">
            Some files may be both on this computer and in Google Drive.{' '}
            <Link
              to={ROUTES.crossDuplicates}
              className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
            >
              Compare Local & Drive
            </Link>
          </p>
        )}
        {alike > 0 && (
          <TechnicalDetails label="More options">
            <SavedPictureData />
          </TechnicalDetails>
        )}
      </div>
    </>
  )
}
