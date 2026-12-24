import { Cloud, ScanSearch } from 'lucide-react'
import { Link } from 'react-router'

import { RecentActivity } from '@/components/dashboard/recent-scans'
import { RedundancyCard } from '@/components/dashboard/redundancy-card'
import { SourceStatus } from '@/components/dashboard/source-status'
import { StorageByType } from '@/components/dashboard/storage-by-type'
import { SummaryCards } from '@/components/dashboard/summary-cards'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useFileSources } from '@/hooks/use-file-sources'
import { useOverview } from '@/hooks/use-overview'
import { ROUTES } from '@/lib/routes'

export function OverviewPage() {
  const overview = useOverview()
  const sources = useFileSources()
  const { isScanningLocal, isScanningDrive, localReports, driveReports } = overview

  return (
    <>
      <PageHeader
        title="Overview"
        description="What CipherSpan knows about your files right now."
        action={
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to={ROUTES.drive}>
                <Cloud aria-hidden />
                {isScanningDrive ? 'View Drive Scan' : 'Scan Google Drive'}
              </Link>
            </Button>
            <Button asChild>
              <Link to={ROUTES.scan}>
                <ScanSearch aria-hidden />
                {isScanningLocal ? 'View Folder Scan' : 'Scan a Folder'}
              </Link>
            </Button>
          </div>
        }
      />
      <div className="mt-8 space-y-5">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          {overview.isLoaded ? (
            <RedundancyCard sources={overview.sources} />
          ) : (
            <Card role="status" className="space-y-5 p-8">
              <span className="sr-only">Loading saved plans</span>
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-12 w-56" />
              <Skeleton className="h-5 w-full" />
            </Card>
          )}
          <SourceStatus
            sources={sources}
            facts={overview.sources}
            scanning={{ local: isScanningLocal, 'google-drive': isScanningDrive }}
          />
        </div>
        <SummaryCards
          sources={overview.sources}
          localReports={localReports}
          driveReports={driveReports}
        />
        <div className="grid gap-5 xl:grid-cols-2">
          <StorageByType localFiles={overview.localFiles} driveFiles={overview.driveFiles} />
          <RecentActivity
            scans={overview.history}
            localReports={localReports}
            driveReports={driveReports}
          />
        </div>
      </div>
    </>
  )
}
