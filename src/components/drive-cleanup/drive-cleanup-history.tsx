import { STATUS_LABELS } from '@/components/drive-cleanup/drive-cleanup-labels'
import { DriveCleanupResults } from '@/components/drive-cleanup/drive-cleanup-results'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmButton } from '@/components/ui/confirm-button'
import { DRIVE_REPORT_FILE_NAME } from '@/core/drive-cleanup/drive-cleanup-report'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { downloadJson } from '@/lib/download'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import type { DriveCleanupReport } from '@/types'

function PastCleanup({ report }: { report: DriveCleanupReport }) {
  const { totals, status, account, startedAt } = report
  const others = totals.approvedFiles - totals.trashedFiles
  return (
    <li>
      <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h3 className="font-medium break-words">{account}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {STATUS_LABELS[status]}, started {formatDateTime(startedAt)}
          </p>
          <p className="mt-1 text-sm">
            {formatCount(totals.trashedFiles)} moved to the trash (
            {formatBytes(totals.trashedBytes)})
            {others > 0 && `, ${formatCount(others)} not confirmed or not moved`}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => downloadJson(DRIVE_REPORT_FILE_NAME, JSON.stringify(report, null, 2))}
          >
            Export Report
          </Button>
          <ConfirmButton
            label="Delete Record"
            confirmLabel="Confirm Delete Record"
            onConfirm={() => void driveCleanup.deleteReport(report.sessionId)}
          />
        </div>
      </div>
      <details open={status === 'interrupted'} className="border-t">
        <summary className="cursor-pointer px-5 py-3 text-sm font-medium outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset">
          Show files
        </summary>
        <DriveCleanupResults files={report.files} />
      </details>
    </li>
  )
}

export function DriveCleanupHistory({ reports }: { reports: readonly DriveCleanupReport[] }) {
  return (
    <section aria-labelledby="drive-history-heading">
      <h2 id="drive-history-heading" className="font-semibold">
        Earlier Drive cleanups
      </h2>
      <Card className="mt-3 overflow-hidden">
        <ul className="divide-y">
          {reports.map((report) => (
            <PastCleanup key={report.sessionId} report={report} />
          ))}
        </ul>
      </Card>
    </section>
  )
}
