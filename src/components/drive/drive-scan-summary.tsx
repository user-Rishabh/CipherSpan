import { CircleAlert, CircleCheck, CircleSlash } from 'lucide-react'

import { DRIVE_ERROR_MESSAGES } from '@/components/drive/drive-labels'
import { StatList } from '@/components/scanner/stat-list'
import { Card } from '@/components/ui/card'
import type { DriveErrorKind, DriveScanProgress } from '@/core/drive/drive-types'
import { formatCount, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

const OUTCOMES = {
  completed: { title: 'Drive scan completed', icon: CircleCheck, tone: 'text-success' },
  cancelled: { title: 'Drive scan cancelled', icon: CircleSlash, tone: 'text-muted-foreground' },
  failed: { title: 'Drive scan stopped early', icon: CircleAlert, tone: 'text-destructive' },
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
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Total files', value: formatCount(progress.filesDiscovered) },
            { label: 'Supported', value: formatCount(progress.supportedFiles) },
            { label: 'Unsupported', value: formatCount(progress.unsupportedFiles) },
            { label: 'Failed requests', value: formatCount(progress.failedMetadata) },
            {
              label: 'Time taken',
              value: progress.elapsedMs < 1000 ? 'Under 1 s' : formatDuration(progress.elapsedMs),
            },
          ]}
        />
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        Supported files have a size and checksums from Google, so they can take part in exact
        duplicate detection. Comparing Drive files isn't available yet.
      </p>
    </Card>
  )
}
