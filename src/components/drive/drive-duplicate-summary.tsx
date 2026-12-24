import { CircleCheck } from 'lucide-react'
import { Link } from 'react-router'

import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { DriveDuplicateTotals } from '@/core/drive/drive-duplicates'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

interface DriveDuplicateSummaryProps {
  totals: DriveDuplicateTotals
  /** False when the scan was cancelled or stopped early. */
  isScanComplete: boolean
  /** Size of the compared files that a cleanup has moved to the trash since. */
  trashedBytes: number
}

export function DriveDuplicateSummary({
  totals,
  isScanComplete,
  trashedBytes,
}: DriveDuplicateSummaryProps) {
  return (
    <Card className="p-5">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
        <h2 role="status" className="flex items-center gap-2.5 font-semibold">
          <CircleCheck className="size-5 text-success" aria-hidden />
          Comparison completed
        </h2>
        {totals.groupCount > 0 && (
          <Button asChild>
            <Link to={ROUTES.driveStaging}>Review in Drive Staging</Link>
          </Button>
        )}
      </div>
      {!isScanComplete && (
        <p role="note" className="mt-2 text-sm text-destructive">
          The Drive scan didn't finish, so files that weren't listed may have copies too. Refresh
          the scan for a complete result.
        </p>
      )}
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Duplicate groups', value: formatCount(totals.groupCount) },
            { label: 'Verified matches', value: formatCount(totals.matchedFiles) },
            { label: 'Duplicate copies', value: formatCount(totals.redundantCopies) },
            { label: 'Not a duplicate', value: formatCount(totals.notDuplicates) },
            { label: 'Unable to verify', value: formatCount(totals.unverifiedFiles) },
            { label: 'Workspace files', value: formatCount(totals.workspaceFiles) },
          ]}
        />
      </div>
      <div className="mt-5 border-t pt-5">
        <StatList
          stats={[
            { label: 'Potential redundant storage', value: formatBytes(totals.redundantBytes) },
            { label: 'Moved to Trash', value: formatBytes(trashedBytes) },
          ]}
        />
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        Potential redundant storage is what the extra copies use if one file in each group is kept.
        Finding duplicates doesn't move or delete anything. Files in the trash use storage until it
        is emptied.
      </p>
    </Card>
  )
}
