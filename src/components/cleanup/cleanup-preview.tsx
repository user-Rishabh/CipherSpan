import { Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { CleanupConfirmation } from '@/components/cleanup/cleanup-confirmation'
import { CleanupGroupCard } from '@/components/cleanup/cleanup-group-card'
import { StatList } from '@/components/scanner/stat-list'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { listSelected } from '@/core/cleanup/cleanup-plan'
import type { CleanupPlan } from '@/core/cleanup/cleanup-types'
import { cleanup } from '@/hooks/use-cleanup'
import { formatBytes, formatCount } from '@/lib/format'

const PAGE_SIZE = 10

interface CleanupPreviewProps {
  plan: CleanupPlan
  selection: ReadonlyMap<string, string>
  startError: string | null
}

export function CleanupPreview({ plan, selection, startError }: CleanupPreviewProps) {
  const [page, setPage] = useState(0)
  const [isConfirming, setIsConfirming] = useState(false)
  const selected = useMemo(() => listSelected(plan, selection), [plan, selection])
  const candidateCount = plan.groups.reduce((sum, { candidates }) => sum + candidates.length, 0)
  const candidateBytes = plan.groups.reduce(
    (sum, { candidates, sizeBytes }) => sum + candidates.length * sizeBytes,
    0,
  )
  const selectedBytes = selected.reduce((sum, { group }) => sum + group.sizeBytes, 0)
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
          <h2 className="font-semibold break-words">Cleanup preview for {plan.rootName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Staging a group didn't approve any deletion. Select each file you want to delete.
          </p>
          <div className="mt-5">
            <StatList
              stats={[
                { label: 'Staged files', value: formatCount(candidateCount) },
                { label: 'Possible recovery', value: formatBytes(candidateBytes) },
                { label: 'Selected files', value: formatCount(selected.length) },
                { label: 'Selected size', value: formatBytes(selectedBytes) },
              ]}
            />
          </div>
          {plan.unavailableGroups > 0 && (
            <p className="mt-4 text-sm text-destructive">
              {formatCount(plan.unavailableGroups)} staged{' '}
              {plan.unavailableGroups === 1 ? "group doesn't" : "groups don't"} match the current
              scan and can't be cleaned up.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3 rounded-b-lg border-t bg-muted/60 p-5">
          <Button
            variant="destructive"
            disabled={selected.length === 0}
            onClick={() => setIsConfirming(true)}
          >
            <Trash2 aria-hidden />
            Review and Delete
          </Button>
          <Button
            variant="outline"
            disabled={selected.length === 0}
            onClick={() =>
              cleanup.select(
                selected.map(({ file }) => file.id),
                false,
              )
            }
          >
            Clear Selection
          </Button>
        </div>
      </Card>

      <section aria-label="Staged groups" className="space-y-4">
        {plan.groups.slice(start, start + PAGE_SIZE).map((group) => (
          <CleanupGroupCard
            key={group.id}
            group={group}
            selection={selection}
            rootName={plan.rootName}
          />
        ))}
        {plan.groups.length > PAGE_SIZE && (
          <Card>
            <TablePagination
              label="Staged group pages"
              page={start / PAGE_SIZE}
              pageSize={PAGE_SIZE}
              total={plan.groups.length}
              totalLabel={`${formatCount(plan.groups.length)} groups`}
              onPageChange={setPage}
            />
          </Card>
        )}
      </section>

      <CleanupConfirmation
        // Each opening is a new decision, so nothing stays ticked from the last one.
        key={String(isConfirming)}
        open={isConfirming}
        items={selected}
        totalBytes={selectedBytes}
        rootName={plan.rootName}
        onClose={() => setIsConfirming(false)}
      />
    </>
  )
}
