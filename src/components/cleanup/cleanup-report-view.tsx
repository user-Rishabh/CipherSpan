import { CircleAlert, CircleCheck, CircleSlash } from 'lucide-react'
import { Link } from 'react-router'

import { CleanupFileResults } from '@/components/cleanup/cleanup-file-results'
import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { CleanupReport } from '@/types'

function getHeading({ status, totals }: CleanupReport) {
  if (status === 'stopped') {
    return { title: 'Stopped early', icon: CircleAlert, tone: 'text-destructive' }
  }
  if (status === 'cancelled') {
    return { title: 'You stopped the removal', icon: CircleSlash, tone: 'text-muted-foreground' }
  }
  return totals.skippedFiles + totals.failedFiles > 0
    ? { title: 'Some files were not deleted', icon: CircleAlert, tone: 'text-destructive' }
    : { title: 'Duplicates removed', icon: CircleCheck, tone: 'text-success' }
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
    { label: 'Files deleted', value: formatCount(totals.deletedFiles) },
    { label: 'Space freed', value: formatBytes(totals.recoveredBytes) },
  ]
  if (totals.skippedFiles > 0) {
    stats.push({ label: 'Skipped', value: formatCount(totals.skippedFiles) })
  }
  if (totals.failedFiles > 0) {
    stats.push({ label: 'Not deleted', value: formatCount(totals.failedFiles) })
  }
  const unfinished = totals.notProcessedFiles + totals.interruptedFiles
  if (unfinished > 0) stats.push({ label: 'Not reached', value: formatCount(unfinished) })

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
          You can find this list again in Activity, and download it there.
        </p>
      </div>
      <CleanupFileResults files={report.files} rootName={report.rootName} />
      <div className="flex flex-wrap gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        <Button onClick={onDone}>Done</Button>
        <Button asChild variant="outline">
          <Link to={ROUTES.scan}>Scan Again</Link>
        </Button>
      </div>
    </Card>
  )
}
