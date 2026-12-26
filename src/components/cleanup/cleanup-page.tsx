import { ArrowLeft, Inbox, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'

import { CleanupPreview } from '@/components/cleanup/cleanup-preview'
import { CleanupProgressPanel } from '@/components/cleanup/cleanup-progress-panel'
import { CleanupReportView } from '@/components/cleanup/cleanup-report-view'
import { RemovalOverview } from '@/components/cleanup/removal-overview'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { cleanup, useCleanup } from '@/hooks/use-cleanup'
import { scanner } from '@/hooks/use-local-scanner'
import { ROUTES } from '@/lib/routes'

function LinkButton({ to, children }: { to: string; children: string }) {
  return (
    <Button asChild variant="outline">
      <Link to={to}>{children}</Link>
    </Button>
  )
}

function CleanupBody() {
  const { state, plan, hasStagingPlan } = useCleanup()

  if (state.status === 'running' && state.progress) {
    return <CleanupProgressPanel progress={state.progress} onCancel={cleanup.cancel} />
  }
  if (state.status === 'finished' && state.report) {
    return <CleanupReportView report={state.report} onDone={cleanup.dismissReport} />
  }
  if (!plan) {
    return (
      <Card>
        <EmptyState
          icon={Inbox}
          title={hasStagingPlan ? 'Scan the folder again first' : 'Your removal list is empty'}
          description={
            hasStagingPlan
              ? 'Your choices are saved. Files may have changed since then, so scan the folder and find its duplicates again before you delete anything.'
              : 'Find duplicate files in a folder, then choose in Review Files which copies to remove. They will be listed here.'
          }
          action={<LinkButton to={ROUTES.scan}>Open My Computer</LinkButton>}
        />
      </Card>
    )
  }

  const support = scanner.getCleanupAccess()?.getSupport()
  if (!support?.supported) {
    return (
      <Card>
        <EmptyState
          icon={TriangleAlert}
          title="This browser can't delete files safely"
          description={
            support?.reason === 'cannot-rename'
              ? 'CipherSpan makes a safety check before it deletes a file, and this browser does not support it. Use an up-to-date Chrome or Edge on a computer.'
              : 'Use an up-to-date Chrome or Edge on a computer.'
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
          description="In Review Files, choose the copy to keep and add the others to your removal list. Files that were already deleted are not listed again."
          action={<LinkButton to={ROUTES.smartReview}>Go to Review Files</LinkButton>}
        />
      </Card>
    )
  }
  return (
    <>
      <RemovalOverview />
      <CleanupPreview
        key={plan.scanId}
        plan={plan}
        selection={state.selection}
        startError={state.startError}
      />
    </>
  )
}

export function CleanupPage() {
  const { state } = useCleanup()
  const isInterrupted = state.pastReports[0]?.status === 'interrupted'

  return (
    <>
      <PageHeader
        title="Remove Duplicates"
        documentTitle="Remove Duplicates from This Computer"
        description="Check your removal list one last time, then delete the files you select. Files deleted from this computer may be gone for good."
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
