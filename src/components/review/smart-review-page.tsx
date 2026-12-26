import { Inbox } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { ReviewDashboard } from '@/components/review/review-dashboard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { driveStaging, staging, useStaging } from '@/hooks/use-staging'
import { ROUTES } from '@/lib/routes'

/** Duplicates of this computer and of Google Drive in one list. Each keeps its own plan. */
export function SmartReviewPage() {
  const { local, 'google-drive': drive } = useReviewPlans()
  const plans = useMemo(() => [local, drive].filter((plan) => plan !== null), [local, drive])
  const localState = useStaging(staging)
  const driveState = useStaging(driveStaging)
  const isLoaded = localState.isLoaded && driveState.isLoaded
  const isPersistent = localState.isPersistent && driveState.isPersistent

  return (
    <>
      <PageHeader
        title="Review Files"
        description="Choose which copies to keep, for many files at once or one by one. Nothing is deleted on this page."
      />
      <SectionTabs section="review" />
      <div className="mt-8 space-y-8">
        {!isPersistent && (
          <p role="alert" className="text-sm text-destructive">
            This browser didn't save your latest choices. They will be lost when you close or reload
            the page.
          </p>
        )}
        {!isLoaded && (
          <Card role="status" className="space-y-4 p-5">
            <span className="sr-only">Loading your saved choices</span>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-8 w-2/3" />
          </Card>
        )}
        {isLoaded && plans.length > 0 && (
          <ReviewDashboard key={plans.map(({ session }) => session.scanId).join()} plans={plans} />
        )}
        {isLoaded && plans.length === 0 && (
          <Card>
            <EmptyState
              icon={Inbox}
              title="Nothing to review yet"
              description="Find duplicate files on this computer or in Google Drive first. Then choose here which copies to keep."
              action={
                <span className="flex flex-wrap justify-center gap-3">
                  <Button asChild variant="outline">
                    <Link to={ROUTES.scan}>Open My Computer</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to={ROUTES.drive}>Open Google Drive</Link>
                  </Button>
                </span>
              }
            />
          </Card>
        )}
      </div>
    </>
  )
}
