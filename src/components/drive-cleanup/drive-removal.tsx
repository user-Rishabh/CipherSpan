import { Cloud, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { RemovalList, type RemovalItem } from '@/components/cleanup/removal-list'
import { SkippedGroups } from '@/components/cleanup/skipped-groups'
import { DriveCleanupAccess } from '@/components/drive-cleanup/drive-cleanup-access'
import { DriveCleanupConfirmation } from '@/components/drive-cleanup/drive-cleanup-confirmation'
import { REASON_LABELS } from '@/components/drive-cleanup/drive-cleanup-labels'
import { DriveCleanupProgressPanel } from '@/components/drive-cleanup/drive-cleanup-progress'
import { DriveCleanupReportView } from '@/components/drive-cleanup/drive-cleanup-report-view'
import { DriveLink } from '@/components/drive/drive-link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  isSelectable,
  listSelectedDriveFiles,
  looksSynced,
} from '@/core/drive-cleanup/drive-cleanup-plan'
import type { DriveCleanupPlan } from '@/core/drive-cleanup/drive-cleanup-types'
import { driveCleanup, useDriveCleanup } from '@/hooks/use-drive-cleanup'
import { formatBytes, formatCount } from '@/lib/format'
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

function listItems(
  { groups }: DriveCleanupPlan,
  rootName: string,
  problems: ReadonlyMap<string, DriveCleanupReason>,
): readonly RemovalItem[] {
  return groups.flatMap(({ id, source, master, candidates, sizeBytes }) =>
    candidates.filter(isSelectable).map((file) => {
      const problem = problems.get(file.id)
      const notes = [
        looksSynced(master, file, rootName) &&
          'This file has the same folder and name as the copy on this computer. If that folder is synced, they are one file, and this would remove both.',
        master.kind === 'google-drive' &&
          master.ownedByMe === false &&
          'The copy you keep belongs to someone else, who can change it, delete it or stop sharing it.',
        problem && `Last time this didn't work: ${REASON_LABELS[problem]}`,
      ]
      return {
        fileId: file.id,
        groupId: id,
        source,
        name: file.name,
        place: file.relativePath,
        sizeBytes,
        keptPlace:
          master.kind === 'local'
            ? `${rootName}/${master.relativePath} on this computer`
            : master.relativePath,
        link: file.webViewLink && <DriveLink name={file.name} href={file.webViewLink} />,
        notes: notes.filter((note) => typeof note === 'string'),
      }
    }),
  )
}

function DriveList({ plan }: { plan: DriveCleanupPlan }) {
  const { state, access, rootName } = useDriveCleanup()
  const { selection, startError, pastReports } = state
  const [isConfirming, setIsConfirming] = useState(false)
  const items = useMemo(
    () => listItems(plan, rootName, listProblems(pastReports, plan.scanId)),
    [plan, rootName, pastReports],
  )
  const selected = useMemo(() => listSelectedDriveFiles(plan, selection), [plan, selection])
  const totalBytes = items.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0)
  const files = `${formatCount(items.length)} ${items.length === 1 ? 'File' : 'Files'}`
  const hasAccess = access.status === 'connected'

  /** What is listed is what the confirmation asks about. It alone allows the removal. */
  function askToConfirm() {
    driveCleanup.select(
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
            <Cloud className="size-5 text-primary" aria-hidden />
            Google Drive
          </h2>
          <p className="mt-1 text-sm break-words text-muted-foreground">
            {files.toLowerCase()} of {plan.account}, {formatBytes(totalBytes)}. You can restore them
            from Trash for 30 days.
          </p>
        </div>
        {hasAccess && items.length > 0 && (
          <Button variant="destructive" size="lg" onClick={askToConfirm}>
            <Trash2 aria-hidden />
            Move {files} to Trash
          </Button>
        )}
      </div>
      {startError && (
        <p role="alert" className="px-5 pb-5 text-sm text-destructive">
          {startError}
        </p>
      )}
      <SkippedGroups count={plan.unavailableGroups} />
      {items.length > 0 && <DriveCleanupAccess access={access} />}
      {items.length > 0 && <RemovalList items={items} />}
      <DriveCleanupConfirmation
        // Each opening is a new decision, so nothing stays ticked from the last one.
        key={String(isConfirming)}
        open={isConfirming}
        items={selected}
        totalBytes={selected.reduce((sum, { group }) => sum + group.sizeBytes, 0)}
        account={plan.account}
        rootName={rootName}
        onClose={() => setIsConfirming(false)}
      />
    </Card>
  )
}

/** The files that go from Google Drive. Null if there are none. */
export function DriveRemoval() {
  const { state, plan } = useDriveCleanup()
  if (state.status === 'running' && state.progress) {
    return <DriveCleanupProgressPanel progress={state.progress} onCancel={driveCleanup.cancel} />
  }
  if (state.status === 'finished' && state.report) {
    return <DriveCleanupReportView report={state.report} onDone={driveCleanup.dismissReport} />
  }
  if (!plan || plan.groups.length + plan.unavailableGroups === 0) return null
  return <DriveList key={plan.scanId} plan={plan} />
}
