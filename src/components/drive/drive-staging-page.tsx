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
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { driveStaging, StagingContext, useStaging } from '@/hooks/use-staging'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { ROUTES } from '@/lib/routes'

const CONTEXT = { staging: driveStaging, source: 'google-drive' } as const

export function DriveStagingPage() {
  const { isLoaded, session, otherSessions, isPersistent } = useStaging(driveStaging)
  const { detection, detect } = useDriveDuplicates()
  const result = detection.status === 'completed' ? detection.result : null

  const plan = useReviewPlans()['google-drive']
  const plans = useMemo(() => plan && [plan], [plan])
  const savedPlans = otherSessions.length > 0 && (
    <SavedPlans plans={otherSessions} current={session} />
  )

  return (
    <StagingContext value={CONTEXT}>
      <PageHeader
        title="Review Files"
        documentTitle="Review Google Drive Files"
        description="Choose which copy to keep, and mark the others for removal. Nothing in Google Drive is changed on this page."
      />
      <SectionTabs section="review" />
      <div className="mt-8 space-y-8">
        {!isPersistent && (
          <p role="alert" className="text-sm text-destructive">
            This browser didn't save your latest decisions. They will be lost when you close or
            reload the page.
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
              description="Find duplicate files in Google Drive first. Then choose here which copies to keep."
              action={
                result && result.groups.length > 0 ? (
                  <Button onClick={detect}>Start Reviewing</Button>
                ) : (
                  <Button asChild variant="outline">
                    <Link to={result ? ROUTES.driveDuplicates : ROUTES.drive}>
                      {result ? 'See Duplicates' : 'Open Google Drive'}
                    </Link>
                  </Button>
                )
              }
            />
          </Card>
        )}
        {!session && savedPlans}
      </div>
    </StagingContext>
  )
}
