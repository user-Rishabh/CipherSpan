import { CircleAlert, CircleCheck, CircleSlash, Download } from 'lucide-react'
import { Link } from 'react-router'

import { CleanupFileResults } from '@/components/cleanup/cleanup-file-results'
import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { REPORT_FILE_NAME } from '@/core/cleanup/cleanup-report'
import { downloadJson } from '@/lib/download'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { CleanupReport } from '@/types'

function getHeading({ status, totals }: CleanupReport) {
  if (status === 'stopped') {
    return { title: 'Cleanup stopped early', icon: CircleAlert, tone: 'text-destructive' }
  }
  if (status === 'cancelled') {
    return { title: 'Cleanup cancelled', icon: CircleSlash, tone: 'text-muted-foreground' }
  }
  return totals.skippedFiles + totals.failedFiles > 0
    ? { title: 'Cleanup finished with problems', icon: CircleAlert, tone: 'text-destructive' }
    : { title: 'Cleanup completed', icon: CircleCheck, tone: 'text-success' }
}

export function CleanupReportView({
  report,
  onDone,
}: {
  report: CleanupReport
  onDone: () => void
}) {
  const { totals, stopMessage } = report
  const { title, icon: Icon, tone } = getHeading(report)
  const stats = [
    { label: 'Deleted files', value: formatCount(totals.deletedFiles) },
    { label: 'Storage recovered', value: formatBytes(totals.recoveredBytes) },
    { label: 'Skipped files', value: formatCount(totals.skippedFiles) },
    { label: 'Failed files', value: formatCount(totals.failedFiles) },
  ]
  const unfinished = totals.notProcessedFiles + totals.interruptedFiles
  if (unfinished > 0) stats.push({ label: 'Not processed', value: formatCount(unfinished) })

  return (
    <Card>
      <div className="p-5">
        <h2 role="status" className="flex items-center gap-2.5 font-semibold">
          <Icon className={cn('size-5', tone)} aria-hidden />
          {title}
        </h2>
        {stopMessage && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {stopMessage}
          </p>
        )}
        <div className="mt-5">
          <StatList stats={stats} />
        </div>
        <p className="mt-5 text-sm text-muted-foreground">
          The report is saved in this browser. Scan the folder again to update the other pages.
        </p>
      </div>
      <CleanupFileResults files={report.files} rootName={report.rootName} />
      <div className="flex flex-wrap gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        <Button onClick={() => downloadJson(REPORT_FILE_NAME, JSON.stringify(report, null, 2))}>
          <Download aria-hidden />
          Export Report
        </Button>
        <Button variant="outline" onClick={onDone}>
          Back to Preview
        </Button>
        <Button asChild variant="outline">
          <Link to={ROUTES.scan}>Go to Local Files</Link>
        </Button>
      </div>
    </Card>
  )
}
