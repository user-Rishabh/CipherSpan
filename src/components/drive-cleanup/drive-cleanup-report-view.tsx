import { CircleAlert, CircleCheck, CircleSlash } from 'lucide-react'
import { Link } from 'react-router'

import { DriveCleanupResults } from '@/components/drive-cleanup/drive-cleanup-results'
import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { ReportExportButtons } from '@/components/cleanup/report-export-buttons'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { DriveCleanupReport } from '@/types'

const TRASH_URL = 'https://drive.google.com/drive/trash'

function getHeading({ status, totals }: DriveCleanupReport) {
  if (status === 'stopped') {
    return { title: 'Stopped early', icon: CircleAlert, tone: 'text-destructive' }
  }
  if (status === 'cancelled') {
    return { title: 'You stopped the removal', icon: CircleSlash, tone: 'text-muted-foreground' }
  }
  return totals.trashedFiles < totals.approvedFiles
    ? { title: 'Some files were not moved', icon: CircleAlert, tone: 'text-destructive' }
    : { title: 'Duplicates moved to Trash', icon: CircleCheck, tone: 'text-success' }
}

interface DriveCleanupReportViewProps {
  report: DriveCleanupReport
  onDone: () => void
}

export function DriveCleanupReportView({ report, onDone }: DriveCleanupReportViewProps) {
  const { totals, stopMessage } = report
  const { title, icon: Icon, tone } = getHeading(report)
  const stats = [
    { label: 'Moved to Trash', value: formatCount(totals.trashedFiles) },
    { label: 'Size in Trash', value: formatBytes(totals.trashedBytes) },
    { label: 'Permanently deleted', value: formatCount(totals.permanentlyDeletedFiles) },
    { label: 'Needs attention', value: formatCount(totals.skippedFiles) },
    { label: 'Not moved', value: formatCount(totals.failedFiles) },
  ]
  if (totals.unknownFiles > 0) {
    stats.push({ label: 'Result unknown', value: formatCount(totals.unknownFiles) })
  }
  if (totals.notProcessedFiles > 0) {
    stats.push({ label: 'Not reached', value: formatCount(totals.notProcessedFiles) })
  }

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
        <p className="mt-5 max-w-prose text-sm leading-relaxed text-muted-foreground">
          Files in Trash still use storage. You get the space back when you{' '}
          <a
            href={TRASH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            empty Trash in Google Drive
          </a>
          , or after 30 days, when Google deletes them permanently. Until then you can restore them
          there. You can find this list again in Activity.
        </p>
      </div>
      <DriveCleanupResults files={report.files} />
      <div className="flex flex-wrap gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        <ReportExportButtons report={report} />
        <Button variant="outline" onClick={onDone}>
          Back to Removal List
        </Button>
        <Button asChild variant="outline">
          <Link to={ROUTES.drive}>Open Google Drive</Link>
        </Button>
      </div>
    </Card>
  )
}
