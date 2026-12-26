import { ArrowLeft, Inbox } from 'lucide-react'
import { Link } from 'react-router'

import { RemovalOverview } from '@/components/cleanup/removal-overview'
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
import type { DriveCleanupReason, DriveCleanupReport } from '@/types'

/** Why files of this scan were not moved, from the most recent attempt for each. */
function listProblems(
  reports: readonly DriveCleanupReport[],
  scanId: string,
): ReadonlyMap<string, DriveCleanupReason> {
  const problems = new Map<string, DriveCleanupReason>()
  // Reports come newest first, so the last one written for a file wins.
  for (const report of reports.toReversed()) {
    if (report.scanId !== scanId) continue
    for (const { scanFileId, reason } of report.files) {
      if (reason) problems.set(scanFileId, reason)
    }
  }
  return problems
}

function CleanupBody() {
  const { state, access, plan, hasStagingPlan, rootName } = useDriveCleanup()

  if (state.status === 'running' && state.progress) {
    return <DriveCleanupProgressPanel progress={state.progress} onCancel={driveCleanup.cancel} />
  }
  if (state.status === 'finished' && state.report) {
    return <DriveCleanupReportView report={state.report} onDone={driveCleanup.dismissReport} />
  }
  if (!plan) {
    return (
      <Card>
        <EmptyState
          icon={Inbox}
          title={hasStagingPlan ? 'Scan and compare again first' : 'Your removal list is empty'}
          description={
            hasStagingPlan
              ? 'Your choices are saved. Files may have changed since then, so scan and find duplicates again before you remove anything. If you compared Local & Drive, scan your folder again too.'
              : 'Find duplicate files in Google Drive, then choose in Review Files which copies to remove. They will be listed here.'
          }
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.drive}>Open Google Drive</Link>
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
          title="Your removal list is empty"
          description="In Review Files, choose the copy to keep and add the others to your removal list. Files that are already in Trash are not listed again."
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.smartReview}>Go to Review Files</Link>
            </Button>
          }
        />
      </Card>
    )
  }
  return (
    <>
      <DriveCleanupAccess access={access} />
      <RemovalOverview />
      <DriveCleanupPreview
        key={plan.scanId}
        plan={plan}
        selection={state.selection}
        startError={state.startError}
        hasAccess={access.status === 'connected'}
        rootName={rootName}
        problems={listProblems(state.pastReports, plan.scanId)}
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
        title="Remove Duplicates"
        documentTitle="Remove Duplicates from Google Drive"
        description="Check your removal list one last time, then move the files you select to Google Drive Trash. You can restore them there."
      />
      <SectionTabs section="remove" />
      <Link
        to={ROUTES.smartReview}
        className="mt-5 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to Review Files
      </Link>
      <div className="mt-6 space-y-8">
        <CleanupBody />
        {isInterrupted && (
          <p role="alert" className="text-sm text-destructive">
            The last removal was cut off.{' '}
            <Link
              to={ROUTES.cleanupHistory}
              className="rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              Check its files in Activity
            </Link>
            .
          </p>
        )}
      </div>
    </>
  )
}
