import { useMemo } from 'react'
import { Link } from 'react-router'

import { StatList } from '@/components/scanner/stat-list'
import { ManifestExport } from '@/components/staging/manifest-export'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmButton } from '@/components/ui/confirm-button'
import { Progress } from '@/components/ui/progress'
import { getStagingStatus } from '@/core/staging/staging-validator'
import { useDeletedCount } from '@/hooks/use-cleanup'
import { useStagingContext } from '@/hooks/use-staging'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import type { StagingSession, StagingTotals } from '@/types'

interface StagingSummaryProps {
  session: StagingSession
  totals: StagingTotals
  isCurrent: boolean
}

export function StagingSummary({ session, totals, isCurrent }: StagingSummaryProps) {
  const { staging, source } = useStagingContext()
  const isDrive = source === 'google-drive'
  const readyCount = useMemo(
    () =>
      session.groups.filter(
        (group) => getStagingStatus(group, session.decisions[group.id]) === 'ready',
      ).length,
    [session],
  )
  const deletedCount = useDeletedCount(session)
  const percent =
    totals.potentialBytes > 0 ? Math.floor((totals.stagedBytes / totals.potentialBytes) * 100) : 0

  return (
    <Card>
      <div className="p-5">
        <h2 className="font-semibold break-words">{isDrive ? 'Review plan' : 'Cleanup plan'} for {session.rootName}</h2>
        <div className="mt-5">
          <StatList
            stats={[
              { label: 'Duplicate groups', value: formatCount(totals.groups) },
              { label: 'Reviewed', value: formatCount(totals.reviewedGroups) },
              { label: 'Staged', value: formatCount(totals.stagedGroups) },
              { label: 'Files marked for removal', value: formatCount(totals.filesMarked) },
            ]}
          />
        </div>
        <div className="mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h3 className="text-sm text-muted-foreground">Storage recovery preview</h3>
            <p className="text-sm tabular-nums">
              <span className="font-semibold">{formatBytes(totals.stagedBytes)}</span> staged of{' '}
              {formatBytes(totals.potentialBytes)} possible
            </p>
          </div>
          <Progress
            value={percent}
            aria-label="Share of possible recovery that is staged"
            className="mt-2"
          />
          <p className="mt-3 text-sm text-muted-foreground">
            This is only a plan. Staging a group doesn't delete files or approve their deletion.
            {isDrive &&
              ' CipherSpan cannot change or delete files in Google Drive, so no storage has been recovered.'}
          </p>
        </div>
        {deletedCount > 0 && (
          <p className="mt-3 text-sm">
            {formatCount(deletedCount)} {deletedCount === 1 ? 'file' : 'files'} of this plan{' '}
            {deletedCount === 1 ? 'was' : 'were'} already deleted in Cleanup. Scan the folder again
            for an up-to-date plan.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        {!isDrive && (
          <ManifestExport
            session={session}
            stagedCount={totals.stagedGroups}
            isCurrent={isCurrent}
          />
        )}
        {readyCount > 0 && (
          <Button variant="outline" onClick={staging.stageAllReady}>
            Stage {formatCount(readyCount)} Ready {readyCount === 1 ? 'Group' : 'Groups'}
          </Button>
        )}
        {totals.stagedGroups > 0 && !isDrive && (
          <Button asChild variant="outline">
            <Link to={ROUTES.cleanup}>Go to Cleanup</Link>
          </Button>
        )}
        <ConfirmButton
          label="Delete Plan"
          confirmLabel="Confirm Delete Plan"
          onConfirm={() => staging.deleteSession(session.scanId)}
        />
      </div>
    </Card>
  )
}
