import { getDriveCounts } from '@/components/drive/drive-labels'
import { StatList } from '@/components/scanner/stat-list'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import type { DriveScanProgress } from '@/core/drive/drive-types'
import type { DriveCoverage } from '@/lib/drive-coverage'
import { formatCount, formatDuration } from '@/lib/format'

interface DriveScanSummaryProps {
  progress: DriveScanProgress
  /** Files that turned out not to be comparable with the others of their size. */
  unresolved?: DriveCoverage['unresolved']
}

export function DriveScanSummary({ progress, unresolved }: DriveScanSummaryProps) {
  const failed = [...(unresolved?.values() ?? [])].filter(
    (reason) => reason === 'no-common-checksum' || reason === 'contradictory',
  ).length
  return (
    <Card className="p-5">
      <h2 className="font-semibold">What was scanned</h2>
      {progress.status !== 'completed' && progress.filesDiscovered > 0 && (
        <p className="mt-1 text-sm text-muted-foreground">
          The list is incomplete. Some folder names may be missing.
        </p>
      )}
      {progress.unreadableEntries > 0 && (
        <p className="mt-1 text-sm text-muted-foreground">
          {formatCount(progress.unreadableEntries)} more{' '}
          {progress.unreadableEntries === 1 ? 'file was' : 'files were'} left out, because Google
          didn't send enough details.
        </p>
      )}
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Files found', value: formatCount(progress.filesDiscovered) },
            {
              label: 'Files that can be compared',
              value: formatCount(progress.filesByClass.comparable - failed),
            },
          ]}
        />
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        Some files, such as Google Docs, Sheets and Slides, can't be compared. They are never called
        duplicates.
      </p>
      <TechnicalDetails label="Scan details" className="mt-4">
        <p className="mb-3 max-w-prose leading-relaxed text-muted-foreground">
          A file can be compared if Google reports its size and at least one checksum, SHA-256 or
          MD5.
        </p>
        <DetailList
          items={[
            ...getDriveCounts(progress).map(({ label, value }) => [label, value] as const),
            [
              'Time taken',
              progress.elapsedMs < 1000 ? 'Under 1 s' : formatDuration(progress.elapsedMs),
            ],
          ]}
        />
      </TechnicalDetails>
    </Card>
  )
}
