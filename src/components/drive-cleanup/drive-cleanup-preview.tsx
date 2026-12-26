import { Trash2 } from 'lucide-react'
import { useId, useMemo, useState } from 'react'

import { DriveCleanupConfirmation } from '@/components/drive-cleanup/drive-cleanup-confirmation'
import { DriveCleanupGroupCard } from '@/components/drive-cleanup/drive-cleanup-group'
import { StatList } from '@/components/scanner/stat-list'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { isSelectable, listSelectedDriveFiles } from '@/core/drive-cleanup/drive-cleanup-plan'
import type { DriveCleanupPlan } from '@/core/drive-cleanup/drive-cleanup-types'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { formatBytes, formatCount } from '@/lib/format'
import type { DriveCleanupReason } from '@/types'

const PAGE_SIZE = 10

interface DriveCleanupPreviewProps {
  plan: DriveCleanupPlan
  selection: ReadonlyMap<string, string>
  startError: string | null
  hasAccess: boolean
  rootName: string
  /** Files that an earlier attempt left in place, with the reason. */
  problems: ReadonlyMap<string, DriveCleanupReason>
}

export function DriveCleanupPreview({
  plan,
  selection,
  startError,
  hasAccess,
  rootName,
  problems,
}: DriveCleanupPreviewProps) {
  const [page, setPage] = useState(0)
  const [isConfirming, setIsConfirming] = useState(false)
  const hintId = useId()
  const selected = useMemo(() => listSelectedDriveFiles(plan, selection), [plan, selection])
  const selectedBytes = selected.reduce((sum, { group }) => sum + group.sizeBytes, 0)
  const offered = plan.groups.flatMap(({ candidates, sizeBytes }) =>
    candidates.filter(isSelectable).map(() => sizeBytes),
  )
  const start = Math.min(page, Math.floor((plan.groups.length - 1) / PAGE_SIZE)) * PAGE_SIZE

  return (
    <>
      {startError && (
        <p role="alert" className="text-sm text-destructive">
          {startError}
        </p>
      )}
      <Card>
        <div className="p-5">
          <h2 className="font-semibold break-words">Your removal list for {plan.account}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Nothing has been moved yet. Select the files you want to move to Trash. Copies on this
            computer always stay.
          </p>
          <div className="mt-5">
            <StatList
              stats={[
                {
                  label: 'Files selected',
                  value: `${formatCount(selected.length)} of ${formatCount(offered.length)}`,
                },
                {
                  label: 'Space you can free up',
                  value: `${formatBytes(selectedBytes)} of ${formatBytes(offered.reduce((sum, bytes) => sum + bytes, 0))}`,
                },
              ]}
            />
          </div>
          {plan.unavailableGroups > 0 && (
            <p className="mt-4 text-sm text-destructive">
              {formatCount(plan.unavailableGroups)}{' '}
              {plan.unavailableGroups === 1 ? "choice doesn't" : "choices don't"} fit the latest
              scan, so {plan.unavailableGroups === 1 ? 'it is' : 'they are'} not listed. Review
              those files again.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-b-lg border-t bg-muted/60 p-5">
          <Button
            variant="destructive"
            disabled={selected.length === 0 || !hasAccess}
            aria-describedby={hasAccess ? undefined : hintId}
            onClick={() => setIsConfirming(true)}
          >
            <Trash2 aria-hidden />
            Review and Move to Trash
          </Button>
          <Button
            variant="outline"
            disabled={selected.length === offered.length}
            onClick={() =>
              driveCleanup.select(
                plan.groups.flatMap(({ candidates }) =>
                  candidates.filter(isSelectable).map(({ id }) => id),
                ),
                true,
              )
            }
          >
            Select All Files
          </Button>
          <Button
            variant="outline"
            disabled={selected.length === 0}
            onClick={() =>
              driveCleanup.select(
                selected.map(({ file }) => file.id),
                false,
              )
            }
          >
            Clear Selection
          </Button>
          {!hasAccess && (
            <p id={hintId} className="text-sm text-muted-foreground">
              Allow moving to Trash first.
            </p>
          )}
        </div>
      </Card>

      <section aria-label="Files on your removal list" className="space-y-4">
        {plan.groups.slice(start, start + PAGE_SIZE).map((group) => (
          <DriveCleanupGroupCard
            key={group.id}
            group={group}
            selection={selection}
            rootName={rootName}
            problems={problems}
          />
        ))}
        {plan.groups.length > PAGE_SIZE && (
          <Card>
            <TablePagination
              label="Removal list pages"
              page={start / PAGE_SIZE}
              pageSize={PAGE_SIZE}
              total={plan.groups.length}
              totalLabel={`${formatCount(plan.groups.length)} groups`}
              onPageChange={setPage}
            />
          </Card>
        )}
      </section>

      <DriveCleanupConfirmation
        // Each opening is a new decision, so nothing stays ticked from the last one.
        key={String(isConfirming)}
        open={isConfirming}
        items={selected}
        totalBytes={selectedBytes}
        account={plan.account}
        rootName={rootName}
        onClose={() => setIsConfirming(false)}
      />
    </>
  )
}
