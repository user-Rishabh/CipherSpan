import { Inbox, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'

import { CleanupPreview } from '@/components/cleanup/cleanup-preview'
import { CleanupProgressPanel } from '@/components/cleanup/cleanup-progress-panel'
import { CleanupReportView } from '@/components/cleanup/cleanup-report-view'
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
          title={hasStagingPlan ? 'Scan the folder again first' : 'Nothing to clean up yet'}
          description={
            hasStagingPlan
              ? 'Files can only be deleted right after they were scanned, hashed and compared in this visit. Your saved plan is kept, and its decisions can be reused in Staging.'
              : 'Find duplicates in a folder, then stage the groups you want to clean up. They will be listed here for a last review.'
          }
          action={<LinkButton to={ROUTES.scan}>Go to Local Files</LinkButton>}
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
              ? 'CipherSpan renames each file before deleting it, to make sure that it is separate from the copy you keep. This browser does not support that. Use an up-to-date Chrome or Edge on a computer.'
              : 'It does not offer a way to delete a file that was opened from a folder. Use an up-to-date Chrome or Edge on a computer.'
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
          description="Stage at least one group with a copy to remove. Files that were already deleted are not listed again."
          action={<LinkButton to={ROUTES.staging}>Go to Staging</LinkButton>}
        />
      </Card>
    )
  }
  return (
    <CleanupPreview
      key={plan.scanId}
      plan={plan}
      selection={state.selection}
      startError={state.startError}
    />
  )
}

export function CleanupPage() {
  const { state } = useCleanup()
  const isInterrupted = state.pastReports[0]?.status === 'interrupted'

  return (
    <>
      <PageHeader
        title="Clean Up Local Files"
        description="Review staged files one last time and delete the ones you approve. Each file is checked again just before it is deleted."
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
