import { CircleCheck } from 'lucide-react'
import { Link } from 'react-router'

import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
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
          {totals.redundantCopies === 0
            ? 'No duplicate files found'
            : `${formatCount(totals.redundantCopies)} duplicate ${totals.redundantCopies === 1 ? 'file' : 'files'} found`}
        </h2>
        {totals.groupCount > 0 && (
          <Button asChild>
            <Link to={ROUTES.driveStaging}>Review Files</Link>
          </Button>
        )}
      </div>
      {!isScanComplete && (
        <p role="note" className="mt-2 text-sm text-destructive">
          The scan didn't finish, so there may be more duplicates. Scan again for a complete result.
        </p>
      )}
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Space you could free up', value: formatBytes(totals.redundantBytes) },
            ...(trashedBytes > 0
              ? [{ label: 'Moved to Trash since then', value: formatBytes(trashedBytes) }]
              : []),
          ]}
        />
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        That is the space the extra copies use, if you keep one of each file. Nothing has been
        removed by looking for them.
      </p>
      <TechnicalDetails label="Scan details" className="mt-4">
        <DetailList
          items={[
            ['Groups of identical files', formatCount(totals.groupCount)],
            ['Files in these groups', formatCount(totals.matchedFiles)],
            ['Files without a duplicate', formatCount(totals.notDuplicates)],
            ['Match not confirmed', formatCount(totals.unverifiedFiles)],
            ['Google Docs, Sheets and Slides', formatCount(totals.workspaceFiles)],
          ]}
        />
      </TechnicalDetails>
    </Card>
  )
}
