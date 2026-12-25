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
import { useTrashedIds } from '@/hooks/use-drive-cleanup'
import { useStagingConflicts, useStagingContext } from '@/hooks/use-staging'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { getPlanName } from '@/lib/staging-list'
import type { StagingSession, StagingTotals } from '@/types'

interface StagingSummaryProps {
  session: StagingSession
  totals: StagingTotals
  isCurrent: boolean
}

export function StagingSummary({ session, totals, isCurrent }: StagingSummaryProps) {
  const { staging, source } = useStagingContext()
  const isLocal = source === 'local'
  const isCross = source === 'cross'
  const findConflicts = useStagingConflicts()
  const readyCount = useMemo(
    () =>
      session.groups.filter(
        (group) =>
          getStagingStatus(group, session.decisions[group.id]) === 'ready' &&
          findConflicts(group, session.decisions[group.id]).length === 0,
      ).length,
    [session, findConflicts],
  )
  const deletedCount = useDeletedCount(session)
  const trashedIds = useTrashedIds()
  const trashedCount = useMemo(
    () => session.groups.flatMap(({ files }) => files).filter(({ id }) => trashedIds.has(id)).length,
    [session, trashedIds],
  )
  const percent =
    totals.potentialBytes > 0 ? Math.floor((totals.stagedBytes / totals.potentialBytes) * 100) : 0

  return (
    <Card>
      <div className="p-5">
        <h2 className="font-semibold break-words">{isLocal ? 'Cleanup plan' : 'Review plan'} for {getPlanName(source, session)}</h2>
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
            {isCross && ' Only its Google Drive copies can be cleaned up. Copies on this computer stay.'}
          </p>
        </div>
        {deletedCount > 0 && (
          <p className="mt-3 text-sm">
            {formatCount(deletedCount)} {deletedCount === 1 ? 'file' : 'files'} of this plan{' '}
            {deletedCount === 1 ? 'was' : 'were'} already deleted in Cleanup. Scan the folder again
            for an up-to-date plan.
          </p>
        )}
        {trashedCount > 0 && (
          <p className="mt-3 text-sm">
            {formatCount(trashedCount)} {trashedCount === 1 ? 'file' : 'files'} of this plan{' '}
            {trashedCount === 1 ? 'is' : 'are'} already in the Google Drive trash. Scan again for an
            up-to-date plan.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        {isLocal && (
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
        {totals.stagedGroups > 0 && (
          <Button asChild variant="outline">
            <Link to={isLocal ? ROUTES.cleanup : ROUTES.driveCleanup}>Go to Cleanup</Link>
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
