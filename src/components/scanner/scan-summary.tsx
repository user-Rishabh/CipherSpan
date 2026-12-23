import { CircleAlert, CircleCheck, CircleSlash, type LucideIcon } from 'lucide-react'

import { ScanIssues } from '@/components/scanner/scan-issues'
import { StatList } from '@/components/scanner/stat-list'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { FinishedScanStatus, ScanIssue, ScanProgress } from '@/types'

const OUTCOMES: Record<
  FinishedScanStatus,
  { title: string; note: string | null; icon: LucideIcon; tone: string }
> = {
  completed: { title: 'Scan completed', note: null, icon: CircleCheck, tone: 'text-success' },
  cancelled: {
    title: 'Scan cancelled',
    note: 'These results cover only the files found before you cancelled.',
    icon: CircleSlash,
    tone: 'text-muted-foreground',
  },
  failed: {
    title: 'Scan stopped early',
    note: 'These results cover only the files found before the problem.',
    icon: CircleAlert,
    tone: 'text-destructive',
  },
}

interface ScanSummaryProps {
  status: FinishedScanStatus
  progress: ScanProgress
  issues: readonly ScanIssue[]
}

export function ScanSummary({ status, progress, issues }: ScanSummaryProps) {
  const issueCount = Math.max(progress.errorCount, progress.filesSkipped, issues.length)
  const { title, note, icon: Icon, tone } = OUTCOMES[status]

  return (
    <Card>
      <div className="p-5">
        <h2 role="status" className="flex items-center gap-2.5 font-semibold">
          <Icon className={cn('size-5', tone)} aria-hidden />
          {title}
        </h2>
        {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
        <div className="mt-5">
          <StatList
            stats={[
              { label: 'Total files', value: formatCount(progress.filesDiscovered) },
              { label: 'Total size', value: formatBytes(progress.bytesDiscovered) },
              { label: 'Skipped files', value: formatCount(progress.filesSkipped) },
              { label: 'Scan errors', value: formatCount(progress.errorCount) },
              { label: 'Time taken', value: progress.elapsedMs < 1000 ? 'Under 1 s' : formatDuration(progress.elapsedMs) },
            ]}
          />
        </div>
      </div>
      {issues.length > 0 && <ScanIssues issues={issues} total={issueCount} />}
    </Card>
  )
}
