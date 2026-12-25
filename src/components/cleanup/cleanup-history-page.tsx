import { History } from 'lucide-react'
import { Link } from 'react-router'

import { CleanupHistory } from '@/components/cleanup/cleanup-history'
import { HistoryScope } from '@/components/cleanup/history-scope'
import { DriveCleanupHistory } from '@/components/drive-cleanup/drive-cleanup-history'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useCleanup } from '@/hooks/use-cleanup'
import { useDriveCleanup } from '@/hooks/use-drive-cleanup'
import { ROUTES } from '@/lib/routes'

export function CleanupHistoryPage() {
  const local = useCleanup().state.pastReports
  const drive = useDriveCleanup().state.pastReports

  return (
    <>
      <PageHeader
        title="Cleanup History"
        description="Your cleanups in this browser, with the result for each file. Files on this computer are deleted. Files in Google Drive are moved to its trash."
      />
      <SectionTabs section="cleanup" />
      <div className="mt-8 space-y-8">
        <HistoryScope />
        {local.length > 0 && <CleanupHistory reports={local} />}
        {drive.length > 0 && <DriveCleanupHistory reports={drive} />}
        {local.length + drive.length === 0 && (
          <Card>
            <EmptyState
              icon={History}
              title="No cleanups yet"
              description="Stage the groups you have reviewed, then clean them up. The record of each cleanup will be kept here."
              action={
                <Button asChild variant="outline">
                  <Link to={ROUTES.staging}>Go to Staging & Review</Link>
                </Button>
              }
            />
          </Card>
        )}
      </div>
    </>
  )
}
