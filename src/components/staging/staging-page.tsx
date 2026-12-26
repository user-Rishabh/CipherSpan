import { Inbox } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { PlanTools } from '@/components/review/plan-tools'
import { ReviewDashboard } from '@/components/review/review-dashboard'
import { SavedPlans } from '@/components/staging/saved-plans'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { staging, useStaging } from '@/hooks/use-staging'
import { useScannerState } from '@/hooks/use-local-scanner'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { ROUTES } from '@/lib/routes'

export function StagingPage() {
  const { isLoaded, session, otherSessions, isPersistent } = useStaging()
  const { view } = useDuplicateDetection()
  const rootName = useScannerState(({ root }) => root?.name ?? '')

  const detection = view.status === 'completed' ? view.result : null
  const canStartPlan = detection !== null && detection.groups.length > 0

  const plan = useReviewPlans()['local']
  const plans = useMemo(() => plan && [plan], [plan])
  const savedPlans = otherSessions.length > 0 && (
    <SavedPlans plans={otherSessions} current={session} />
  )

  return (
    <>
      <PageHeader
        title="Review Files"
        description="Choose which copy to keep, and mark the others for removal. Nothing is deleted on this page."
      />
      <SectionTabs section="review" />
      <div className="mt-8 space-y-8">
        {!isPersistent && (
          <p role="alert" className="text-sm text-destructive">
            This browser didn't save your latest decisions. They will be lost when you close or
            reload the page, so download your choices to keep them.
          </p>
        )}

        {!isLoaded && (
          <Card role="status" className="space-y-4 p-5">
            <span className="sr-only">Loading your saved choices</span>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-8 w-2/3" />
          </Card>
        )}

        {isLoaded && plan && plans && (
          <>
            <ReviewDashboard key={plan.session.scanId} plans={plans}>
              {savedPlans}
            </ReviewDashboard>
            <PlanTools plan={plan} />
          </>
        )}
        {isLoaded && !session && (
          <Card>
            <EmptyState
              icon={Inbox}
              title="Nothing to review yet"
              description="Find duplicate files in a folder first. Then choose here which copies to keep."
              action={
                canStartPlan ? (
                  <Button onClick={() => void staging.syncDetection(detection, rootName)}>
                    Start Reviewing
                  </Button>
                ) : (
                  <Button asChild variant="outline">
                    <Link to={detection === null ? ROUTES.scan : ROUTES.duplicates}>
                      {detection === null ? 'Open My Computer' : 'See Duplicates'}
                    </Link>
                  </Button>
                )
              }
            />
          </Card>
        )}

        {!session && savedPlans}
      </div>
    </>
  )
}
