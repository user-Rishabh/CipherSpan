import { CircleAlert, CircleCheck, CircleSlash } from 'lucide-react'

import { DRIVE_ERROR_MESSAGES, getDriveCounts } from '@/components/drive/drive-labels'
import { StatList } from '@/components/scanner/stat-list'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import type { DriveErrorKind, DriveScanProgress } from '@/core/drive/drive-types'
import { formatCount, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

const OUTCOMES = {
  completed: { title: 'Google Drive scan finished', icon: CircleCheck, tone: 'text-success' },
  cancelled: { title: 'You stopped the scan', icon: CircleSlash, tone: 'text-muted-foreground' },
  failed: { title: 'The scan stopped early', icon: CircleAlert, tone: 'text-destructive' },
}

interface DriveScanSummaryProps {
  status: keyof typeof OUTCOMES
  progress: DriveScanProgress
  failure: DriveErrorKind | null
}

export function DriveScanSummary({ status, progress, failure }: DriveScanSummaryProps) {
  const { title, icon: Icon, tone } = OUTCOMES[status]
  return (
    <Card className="p-5">
      <h2 role="status" className="flex items-center gap-2.5 font-semibold">
        <Icon className={cn('size-5', tone)} aria-hidden />
        {title}
      </h2>
      {failure && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {DRIVE_ERROR_MESSAGES[failure]}
        </p>
      )}
      {status !== 'completed' && progress.filesDiscovered > 0 && (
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
              value: formatCount(progress.filesByClass.comparable),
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
