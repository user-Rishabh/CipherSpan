import { Inbox } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { SyncNotice } from '@/components/cross-environment/sync-notice'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { PlanTools } from '@/components/review/plan-tools'
import { ReviewDashboard } from '@/components/review/review-dashboard'
import { SavedPlans } from '@/components/staging/saved-plans'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useCrossMatches } from '@/hooks/use-cross-matches'
import { crossStaging, StagingContext, useStaging } from '@/hooks/use-staging'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { ROUTES } from '@/lib/routes'

const CONTEXT = { staging: crossStaging, source: 'cross' } as const

export function CrossStagingPage() {
  const { isLoaded, session, otherSessions, isPersistent } = useStaging(crossStaging)
  const { state, match } = useCrossMatches()
  const result = state.status === 'completed' ? state.result : null

  const plan = useReviewPlans()['cross']
  const plans = useMemo(() => plan && [plan], [plan])
  const savedPlans = otherSessions.length > 0 && (
    <SavedPlans plans={otherSessions} current={session} />
  )

  return (
    <StagingContext value={CONTEXT}>
      <PageHeader
        title="Review Files"
        documentTitle="Review Files in Both Places"
        description="Choose which copy to keep, on this computer or in Google Drive, and mark the others for removal. Nothing is changed on this page."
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
              <SyncNotice />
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
              description="Compare this computer with Google Drive first. Then choose here which copies to keep."
              action={
                result && result.groups.both.length > 0 ? (
                  <Button onClick={match}>Start Reviewing</Button>
                ) : (
                  <Button asChild variant="outline">
                    <Link to={ROUTES.crossDuplicates}>Compare Local & Drive</Link>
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
