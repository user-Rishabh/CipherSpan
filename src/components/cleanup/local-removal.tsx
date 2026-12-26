import { Monitor, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { CleanupConfirmation } from '@/components/cleanup/cleanup-confirmation'
import { CleanupProgressPanel } from '@/components/cleanup/cleanup-progress-panel'
import { CleanupReportView } from '@/components/cleanup/cleanup-report-view'
import { RemovalList, type RemovalItem } from '@/components/cleanup/removal-list'
import { SkippedGroups } from '@/components/cleanup/skipped-groups'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { listSelected } from '@/core/cleanup/cleanup-plan'
import type { CleanupPlan } from '@/core/cleanup/cleanup-types'
import { cleanup, useCleanup } from '@/hooks/use-cleanup'
import { scanner } from '@/hooks/use-local-scanner'
import { formatBytes, formatCount } from '@/lib/format'

function listItems({ groups, rootName }: CleanupPlan): readonly RemovalItem[] {
  return groups.flatMap(({ id, candidates, retained, sizeBytes }) =>
    candidates.map((file) => ({
      fileId: file.id,
      groupId: id,
      source: 'local' as const,
      name: file.name,
      place: `${rootName}/${file.relativePath}`,
      sizeBytes,
      keptPlace: `${rootName}/${retained.relativePath}`,
    })),
  )
}

function LocalList({ plan }: { plan: CleanupPlan }) {
  const { selection, startError } = useCleanup().state
  const [isConfirming, setIsConfirming] = useState(false)
  const items = useMemo(() => listItems(plan), [plan])
  const selected = useMemo(() => listSelected(plan, selection), [plan, selection])
  const totalBytes = items.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0)
  const support = scanner.getCleanupAccess()?.getSupport()
  const files = `${formatCount(items.length)} ${items.length === 1 ? 'File' : 'Files'}`

  /** What is listed is what the confirmation asks about. It alone allows the removal. */
  function askToConfirm() {
    cleanup.select(
      items.map(({ fileId }) => fileId),
      true,
    )
    setIsConfirming(true)
  }

  return (
    <Card>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2.5 text-lg font-semibold">
            <Monitor className="size-5 text-primary" aria-hidden />
            My Computer
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {files.toLowerCase()}, {formatBytes(totalBytes)}. They may not go to the Recycle Bin.
          </p>
        </div>
        {support?.supported && items.length > 0 && (
          <Button variant="destructive" size="lg" onClick={askToConfirm}>
            <Trash2 aria-hidden />
            Delete {files}
          </Button>
        )}
      </div>
      {!support?.supported && (
        <p role="alert" className="px-5 pb-5 text-sm text-destructive">
          This browser can't delete files safely. Use an up-to-date Chrome or Edge on a computer.
        </p>
      )}
      {startError && (
        <p role="alert" className="px-5 pb-5 text-sm text-destructive">
          {startError}
        </p>
      )}
      <SkippedGroups count={plan.unavailableGroups} />
      {items.length > 0 && <RemovalList items={items} />}
      <CleanupConfirmation
        // Each opening is a new decision, so nothing stays ticked from the last one.
        key={String(isConfirming)}
        open={isConfirming}
        items={selected}
        totalBytes={selected.reduce((sum, { group }) => sum + group.sizeBytes, 0)}
        rootName={plan.rootName}
        onClose={() => setIsConfirming(false)}
      />
    </Card>
  )
}

/** The files that go from this computer. Null if there are none. */
export function LocalRemoval() {
  const { state, plan } = useCleanup()
  if (state.status === 'running' && state.progress) {
    return <CleanupProgressPanel progress={state.progress} onCancel={cleanup.cancel} />
  }
  if (state.status === 'finished' && state.report) {
    return <CleanupReportView report={state.report} onDone={cleanup.dismissReport} />
  }
  if (!plan || plan.groups.length + plan.unavailableGroups === 0) return null
  return <LocalList key={plan.scanId} plan={plan} />
}
