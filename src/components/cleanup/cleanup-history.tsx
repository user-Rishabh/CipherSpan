import { CleanupFileResults } from '@/components/cleanup/cleanup-file-results'
import { SESSION_LABELS } from '@/components/cleanup/cleanup-labels'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmButton } from '@/components/ui/confirm-button'
import { REPORT_FILE_NAME } from '@/core/cleanup/cleanup-report'
import { cleanup } from '@/hooks/use-cleanup'
import { downloadJson } from '@/lib/download'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import type { CleanupReport } from '@/types'

function PastCleanup({ report }: { report: CleanupReport }) {
  const { totals, status, rootName, startedAt } = report
  const problems = totals.approvedFiles - totals.deletedFiles
  return (
    <li>
      <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h3 className="font-medium break-words">{rootName}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {SESSION_LABELS[status]}, started {formatDateTime(startedAt)}
          </p>
          <p className="mt-1 text-sm">
            {formatCount(totals.deletedFiles)} deleted, {formatBytes(totals.recoveredBytes)}{' '}
            recovered{problems > 0 && `, ${formatCount(problems)} not deleted`}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => downloadJson(REPORT_FILE_NAME, JSON.stringify(report, null, 2))}
          >
            Export Report
          </Button>
          <ConfirmButton
            label="Delete Record"
            confirmLabel="Confirm Delete Record"
            onConfirm={() => void cleanup.deleteReport(report.sessionId)}
          />
        </div>
      </div>
      {/* An interrupted cleanup may have left a file under a temporary name. */}
      <details open={status === 'interrupted'} className="border-t">
        <summary className="cursor-pointer px-5 py-3 text-sm font-medium outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset">
          Show files
        </summary>
        <CleanupFileResults files={report.files} rootName={rootName} />
      </details>
    </li>
  )
}

export function CleanupHistory({ reports }: { reports: readonly CleanupReport[] }) {
  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading" className="font-semibold">
        Earlier cleanups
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
