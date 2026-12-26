import { NextStepCard } from '@/components/dashboard/next-step-card'
import { RecentActivity } from '@/components/dashboard/recent-scans'
import { ResultsCard } from '@/components/dashboard/results-card'
import { SourceStatus } from '@/components/dashboard/source-status'
import { StorageByType } from '@/components/dashboard/storage-by-type'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useFileSources } from '@/hooks/use-file-sources'
import { useOverview } from '@/hooks/use-overview'

export function OverviewPage() {
  const overview = useOverview()
  const sources = useFileSources()
  const { localFiles, driveFiles, history, localReports, driveReports } = overview
  const hasFiles = localFiles.length + driveFiles.length > 0
  const hasActivity = history.length + localReports.length + driveReports.length > 0

  return (
    <>
      <PageHeader
        title="Home"
        description="Find files you have more than once, and free up space in four steps."
      />
      <div className="mt-8 space-y-8">
        {overview.isLoaded ? (
          <>
            <NextStepCard next={overview.nextStep} />
            <ResultsCard
              sources={overview.sources}
              localReports={localReports}
              driveReports={driveReports}
            />
          </>
        ) : (
          <Card role="status" className="space-y-5 p-8">
            <span className="sr-only">Loading your saved choices</span>
            <Skeleton className="h-7 w-72" />
            <Skeleton className="h-5 w-full max-w-lg" />
            <Skeleton className="h-11 w-40" />
          </Card>
        )}
        <SourceStatus
          sources={sources}
          facts={overview.sources}
          scanning={{ local: overview.isScanningLocal, 'google-drive': overview.isScanningDrive }}
        />
        {(hasFiles || hasActivity) && (
          <details>
            <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              More about your files
            </summary>
            <div className="mt-4 grid items-start gap-5 xl:grid-cols-2">
              {hasFiles && <StorageByType localFiles={localFiles} driveFiles={driveFiles} />}
              {hasActivity && (
                <RecentActivity
                  scans={history}
                  localReports={localReports}
                  driveReports={driveReports}
                />
              )}
            </div>
          </details>
        )}
      </div>
    </>
  )
}
