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
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { driveStaging, StagingContext, useStaging } from '@/hooks/use-staging'
import { ROUTES } from '@/lib/routes'

const CONTEXT = { staging: driveStaging, source: 'google-drive' } as const

export function DriveStagingPage() {
  const { isLoaded, session, totals, otherSessions, isPersistent } = useStaging(driveStaging)
  const { detection, detect } = useDriveDuplicates()
  const result = detection.status === 'completed' ? detection.result : null

  const savedPlans = otherSessions.length > 0 && (
    <SavedPlans plans={otherSessions} current={session} />
  )

  return (
    <StagingContext value={CONTEXT}>
      <PageHeader
        title="Staging & Review"
        documentTitle="Google Drive Staging & Review"
        description="Choose which file to keep in each group, and mark the others as proposed for removal. Nothing in Google Drive is changed on this page."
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
            {savedPlans}
          </StagingDashboard>
        )}
        {isLoaded && !session && (
          <Card>
            <EmptyState
              icon={Inbox}
              title="No Drive plan yet"
              description="Find duplicates in Google Drive first. Each group of identical files can then be reviewed here."
              action={
                result && result.groups.length > 0 ? (
                  <Button onClick={detect}>Start a New Plan</Button>
                ) : (
                  <Button asChild variant="outline">
                    <Link to={ROUTES.driveDuplicates}>Go to Drive Duplicates</Link>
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
