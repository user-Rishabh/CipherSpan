import { useMemo } from 'react'
import { Link } from 'react-router'

import { StatList } from '@/components/scanner/stat-list'
import { ManifestExport } from '@/components/staging/manifest-export'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmButton } from '@/components/ui/confirm-button'
import { Progress } from '@/components/ui/progress'
import { Tip } from '@/components/ui/tip'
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
    () =>
      session.groups.flatMap(({ files }) => files).filter(({ id }) => trashedIds.has(id)).length,
    [session, trashedIds],
  )
  const percent =
    totals.potentialBytes > 0 ? Math.floor((totals.stagedBytes / totals.potentialBytes) * 100) : 0

  return (
    <Card>
      <div className="p-5">
        <div className="flex items-start gap-1">
          <h2 className="font-semibold break-words">
            Your choices for {getPlanName(source, session)}
          </h2>
          <span className="-my-0.5">
            <Tip label="How this works">
              Open a file below and select “Keep This File” on the copy you want. Then choose “Add
              to Removal List” to mark the others. You confirm the removal on the next page.
            </Tip>
          </span>
        </div>
        <div className="mt-5">
          <StatList
            stats={[
              {
                label: 'Reviewed',
                value: `${formatCount(totals.reviewedGroups)} of ${formatCount(totals.groups)}`,
              },
              { label: 'Files on your removal list', value: formatCount(totals.filesMarked) },
            ]}
          />
        </div>
        <div className="mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h3 className="text-sm text-muted-foreground">
              {isCross ? 'Space used by the files you marked' : 'Space you will free up'}
            </h3>
            <p className="text-sm tabular-nums">
              <span className="font-semibold">{formatBytes(totals.stagedBytes)}</span> of{' '}
              {formatBytes(totals.potentialBytes)} possible
            </p>
          </div>
          <Progress
            value={percent}
            aria-label="Share of the possible space that is on your removal list"
            className="mt-2"
          />
          <p className="mt-3 text-sm text-muted-foreground">
            Files on the removal list stay where they are until you confirm the removal.
            {isCross &&
              ' Only the copies in Google Drive can be removed here. Copies on this computer stay.'}
          </p>
        </div>
        {deletedCount > 0 && (
          <p className="mt-3 text-sm">
            {formatCount(deletedCount)} {deletedCount === 1 ? 'file' : 'files'} from this list{' '}
            {deletedCount === 1 ? 'was' : 'were'} already deleted. Scan the folder again to update
            the list.
          </p>
        )}
        {trashedCount > 0 && (
          <p className="mt-3 text-sm">
            {formatCount(trashedCount)} {trashedCount === 1 ? 'file' : 'files'} from this list{' '}
            {trashedCount === 1 ? 'is' : 'are'} already in Google Drive Trash. Scan again to update
            the list.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        {totals.stagedGroups > 0 && (
          <Button asChild>
            <Link to={isLocal ? ROUTES.cleanup : ROUTES.driveCleanup}>
              Continue to Remove Duplicates
            </Link>
          </Button>
        )}
        {readyCount > 0 && (
          <Button variant="outline" onClick={staging.stageAllReady}>
            Add {formatCount(readyCount)} Reviewed to Removal List
          </Button>
        )}
        {isLocal && (
          <ManifestExport
            session={session}
            stagedCount={totals.stagedGroups}
            isCurrent={isCurrent}
          />
        )}
        <ConfirmButton
          label="Delete My Choices"
          confirmLabel="Confirm Delete My Choices"
          onConfirm={() => staging.deleteSession(session.scanId)}
        />
      </div>
    </Card>
  )
}
