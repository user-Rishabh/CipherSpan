import { ScanIssues } from '@/components/scanner/scan-issues'
import { StatList } from '@/components/scanner/stat-list'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import { formatBytes, formatCount, formatDuration } from '@/lib/format'
import type { ScanIssue, ScanProgress } from '@/types'

interface ScanSummaryProps {
  progress: ScanProgress
  issues: readonly ScanIssue[]
}

export function ScanSummary({ progress, issues }: ScanSummaryProps) {
  const issueCount = Math.max(progress.errorCount, progress.filesSkipped, issues.length)

  return (
    <Card>
      <div className="p-5">
        <h2 className="font-semibold">What was scanned</h2>
        <div className="mt-5">
          <StatList
            stats={[
              { label: 'Files found', value: formatCount(progress.filesDiscovered) },
              { label: 'Total size', value: formatBytes(progress.bytesDiscovered) },
            ]}
          />
        </div>
        {issueCount > 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            {formatCount(issueCount)} {issueCount === 1 ? "item couldn't" : "items couldn't"} be
            included. The list below says why.
          </p>
        )}
        <TechnicalDetails className="mt-4">
          <DetailList
            items={[
              ['Files skipped', formatCount(progress.filesSkipped)],
              ['Errors', formatCount(progress.errorCount)],
              [
                'Time taken',
                progress.elapsedMs < 1000 ? 'Under 1 s' : formatDuration(progress.elapsedMs),
              ],
            ]}
          />
        </TechnicalDetails>
      </div>
      {issues.length > 0 && <ScanIssues issues={issues} total={issueCount} />}
    </Card>
  )
}
