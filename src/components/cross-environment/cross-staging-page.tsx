import { Inbox } from 'lucide-react'
import { Link } from 'react-router'

import { SyncNotice } from '@/components/cross-environment/sync-notice'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { SavedPlans } from '@/components/staging/saved-plans'
import { StagingDashboard } from '@/components/staging/staging-dashboard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useCrossMatches } from '@/hooks/use-cross-matches'
import { crossStaging, StagingContext, useStaging } from '@/hooks/use-staging'
import { ROUTES } from '@/lib/routes'

const CONTEXT = { staging: crossStaging, source: 'cross' } as const

export function CrossStagingPage() {
  const { isLoaded, session, totals, otherSessions, isPersistent } = useStaging(crossStaging)
  const { state, match } = useCrossMatches()
  const result = state.status === 'completed' ? state.result : null

  const savedPlans = otherSessions.length > 0 && (
    <SavedPlans plans={otherSessions} current={session} />
  )

  return (
    <StagingContext value={CONTEXT}>
      <PageHeader
        title="Staging & Review"
        documentTitle="Staging & Review for Both Places"
        description="Choose which copy to keep, on this computer or in Google Drive, and mark the others as proposed for removal. No file is changed on this page."
      />
      <SectionTabs section="staging" />
      <div className="mt-8 space-y-8">
        {!isPersistent && (
          <p role="alert" className="text-sm text-destructive">
            This browser didn't save your latest decisions. They will be lost when you close or
            reload the page.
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
            isCurrent={result?.scanId === session.scanId}
          >
            <SyncNotice />
            {savedPlans}
          </StagingDashboard>
        )}
        {isLoaded && !session && (
          <Card>
            <EmptyState
              icon={Inbox}
              title="No plan for both places yet"
              description="Compare this computer with Google Drive first. Each group with copies in both places can then be reviewed here."
              action={
                result && result.groups.both.length > 0 ? (
                  <Button onClick={match}>Start a New Plan</Button>
                ) : (
                  <Button asChild variant="outline">
                    <Link to={ROUTES.crossDuplicates}>Go to Both Places</Link>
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
