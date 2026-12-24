import { Inbox } from 'lucide-react'
import { Link } from 'react-router'

import { DriveCleanupAccess } from '@/components/drive-cleanup/drive-cleanup-access'
import { DriveCleanupPreview } from '@/components/drive-cleanup/drive-cleanup-preview'
import { DriveCleanupProgressPanel } from '@/components/drive-cleanup/drive-cleanup-progress'
import { DriveCleanupReportView } from '@/components/drive-cleanup/drive-cleanup-report-view'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { driveCleanup, useDriveCleanup } from '@/hooks/use-drive-cleanup'
import { ROUTES } from '@/lib/routes'

function CleanupBody() {
  const { state, access, plan, hasStagingPlan } = useDriveCleanup()

  if (state.status === 'running' && state.progress) {
    return (
      <DriveCleanupProgressPanel progress={state.progress} onCancel={driveCleanup.cancel} />
    )
  }
  if (state.status === 'finished' && state.report) {
    return <DriveCleanupReportView report={state.report} onDone={driveCleanup.dismissReport} />
  }
  if (!plan) {
    return (
      <Card>
        <EmptyState
          icon={Inbox}
          title={hasStagingPlan ? 'Scan Google Drive again first' : 'Nothing to clean up yet'}
          description={
            hasStagingPlan
              ? 'Files can only be moved to the trash after they were scanned and compared in this visit. Your saved plan is kept, and its decisions can be reused in Staging.'
              : 'Find duplicates in Google Drive, then stage the groups you want to clean up. They will be listed here for a last review.'
          }
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.drive}>Go to Drive Files</Link>
            </Button>
          }
        />
      </Card>
    )
  }
  if (plan.groups.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Inbox}
          title="No staged files"
          description="Stage at least one group with a file to remove. Files that were already moved to the trash are not listed again."
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.driveStaging}>Go to Drive Staging</Link>
            </Button>
          }
        />
      </Card>
    )
  }
  return (
    <>
      <DriveCleanupAccess access={access} />
      <DriveCleanupPreview
        key={plan.scanId}
        plan={plan}
        selection={state.selection}
        startError={state.startError}
        hasAccess={access.status === 'connected'}
      />
    </>
  )
}

export function DriveCleanupPage() {
  const { state } = useDriveCleanup()
  const isInterrupted = state.pastReports[0]?.status === 'interrupted'

  return (
    <>
      <PageHeader
        title="Clean Up Google Drive"
        description="Review staged files one last time and move the ones you approve to the Google Drive trash. CipherSpan never deletes Drive files permanently."
      />
      <SectionTabs section="cleanup" />
      <div className="mt-8 space-y-8">
        <CleanupBody />
        {isInterrupted && (
          <p role="alert" className="text-sm text-destructive">
            Your last cleanup was cut off.{' '}
            <Link
              to={ROUTES.cleanupHistory}
              className="rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              Check its files in Cleanup History
            </Link>
            .
          </p>
        )}
      </div>
    </>
  )
}
