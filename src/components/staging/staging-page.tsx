import { Inbox } from 'lucide-react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { SavedPlans } from '@/components/staging/saved-plans'
import { StagingDashboard } from '@/components/staging/staging-dashboard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { staging, useStaging } from '@/hooks/use-staging'
import { useScannerState } from '@/hooks/use-local-scanner'
import { ROUTES } from '@/lib/routes'

export function StagingPage() {
  const { isLoaded, session, totals, otherSessions, isPersistent } = useStaging()
  const { view } = useDuplicateDetection()
  const rootName = useScannerState(({ root }) => root?.name ?? '')

  const detection = view.status === 'completed' ? view.result : null
  const isCurrent = detection !== null && detection.scanId === session?.scanId
  const canStartPlan = detection !== null && detection.groups.length > 0

  const savedPlans = otherSessions.length > 0 && (
    <SavedPlans plans={otherSessions} current={session} />
  )

  return (
    <>
      <PageHeader
        title="Staging & Review"
        description="Choose which copy to keep in each group, and plan what could be removed. Nothing is deleted on this page."
      />
      <SectionTabs section="staging" />
      <div className="mt-8 space-y-8">
        {!isPersistent && (
          <p role="alert" className="text-sm text-destructive">
            This browser didn't save your latest decisions. They will be lost when you close or
            reload the page, so export the plan to keep it.
          </p>
        )}

        {!isLoaded && (
          <Card role="status" className="space-y-4 p-5">
            <span className="sr-only">Loading saved plans</span>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-8 w-2/3" />
          </Card>
        )}

        {isLoaded && session && totals && (
          <StagingDashboard
            key={session.scanId}
            session={session}
            totals={totals}
            isCurrent={isCurrent}
          >
            {savedPlans}
          </StagingDashboard>
        )}

        {isLoaded && !session && (
          <Card>
            <EmptyState
              icon={Inbox}
              title="No plan yet"
              description="Find duplicates in a folder first. Each group of identical files can then be reviewed here."
              action={
                canStartPlan ? (
                  <Button onClick={() => void staging.syncDetection(detection, rootName)}>
                    Start a New Plan
                  </Button>
                ) : (
                  <Button asChild variant="outline">
                    <Link to={ROUTES.duplicates}>Go to Duplicates</Link>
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
